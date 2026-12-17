from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import AppError
from app.models.audit_log import AuditLog
from app.models.project import Project
from app.models.task import Task, TaskRequirement
from app.models.user import User
from app.schemas.common import AuditLogResponse
from app.schemas.task import (
    TaskCreateRequest,
    TaskRequirementResponse,
    TaskResponse,
    TaskUpdateRequest,
)
from app.services.audit_service import record_audit_log

ALLOWED_DIRECT_TRANSITIONS: dict[str, set[str]] = {
    "TODO": {"IN_PROGRESS"},
}


async def _load_user_names(
    db: AsyncSession, company_id: UUID, user_ids: set[UUID]
) -> dict[UUID, str]:
    if not user_ids:
        return {}
    res = await db.execute(
        select(User.id, User.name).where(
            User.company_id == company_id,
            User.id.in_(user_ids),
        )
    )
    return {row.id: row.name for row in res.all()}


async def _load_project_titles(
    db: AsyncSession, company_id: UUID, project_ids: set[UUID]
) -> dict[UUID, str]:
    if not project_ids:
        return {}
    res = await db.execute(
        select(Project.id, Project.title).where(
            Project.company_id == company_id,
            Project.id.in_(project_ids),
        )
    )
    return {row.id: row.title for row in res.all()}


async def serialize_tasks(
    db: AsyncSession, company_id: UUID, tasks: list[Task]
) -> list[TaskResponse]:
    user_ids: set[UUID] = set()
    project_ids: set[UUID] = set()
    for t in tasks:
        project_ids.add(t.project_id)
        user_ids.add(t.creator_id)
        if t.assignee_id:
            user_ids.add(t.assignee_id)

    user_names = await _load_user_names(db, company_id, user_ids)
    project_titles = await _load_project_titles(db, company_id, project_ids)

    items: list[TaskResponse] = []
    for t in tasks:
        req = (
            TaskRequirementResponse.model_validate(t.requirements)
            if t.requirements
            else None
        )
        items.append(
            TaskResponse(
                id=t.id,
                project_id=t.project_id,
                company_id=t.company_id,
                assignee_id=t.assignee_id,
                creator_id=t.creator_id,
                title=t.title,
                description=t.description,
                status=t.status,
                deadline=t.deadline,
                created_at=t.created_at,
                project_title=project_titles.get(t.project_id),
                assignee_name=user_names.get(t.assignee_id) if t.assignee_id else None,
                creator_name=user_names.get(t.creator_id),
                requirements=req,
            )
        )
    return items


async def get_task_for_user(
    db: AsyncSession, task_id: UUID, current_user: User
) -> Task:
    res = await db.execute(
        select(Task)
        .options(selectinload(Task.requirements))
        .where(Task.id == task_id, Task.company_id == current_user.company_id)
    )
    task = res.scalar_one_or_none()
    if task is None:
        raise AppError(
            code="TASK_NOT_FOUND",
            message="Задача не найдена",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    if current_user.role == "WORKER" and task.assignee_id != current_user.id:
        raise AppError(
            code="FORBIDDEN",
            message="У вас нет доступа к этой задаче",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return task


async def _validate_assignee(
    db: AsyncSession, company_id: UUID, assignee_id: UUID | None
) -> None:
    if assignee_id is None:
        return
    res = await db.execute(
        select(User.id).where(
            User.id == assignee_id,
            User.company_id == company_id,
            User.is_active.is_(True),
        )
    )
    if res.scalar_one_or_none() is None:
        raise AppError(
            code="ASSIGNEE_NOT_FOUND",
            message="Указанный исполнитель не найден в компании",
            status_code=status.HTTP_400_BAD_REQUEST,
        )


async def create_task(
    db: AsyncSession, current_user: User, data: TaskCreateRequest
) -> TaskResponse:
    project_res = await db.execute(
        select(Project).where(
            Project.id == data.project_id,
            Project.company_id == current_user.company_id,
        )
    )
    project = project_res.scalar_one_or_none()
    if project is None:
        raise AppError(
            code="PROJECT_NOT_FOUND",
            message="Проект не найден",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    if project.status == "ARCHIVED":
        raise AppError(
            code="PROJECT_ARCHIVED",
            message="Нельзя создавать задачи в архивном проекте",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    await _validate_assignee(db, current_user.company_id, data.assignee_id)

    task = Task(
        project_id=project.id,
        company_id=current_user.company_id,
        assignee_id=data.assignee_id,
        creator_id=current_user.id,
        title=data.title.strip(),
        description=data.description,
        status="TODO",
        deadline=data.deadline,
    )
    db.add(task)
    await db.flush()

    req = TaskRequirement(
        task_id=task.id,
        min_photos=data.requirements.min_photos,
        require_document=data.requirements.require_document,
        checklist_template=[
            item.strip() for item in data.requirements.checklist_template if item.strip()
        ],
    )
    db.add(req)

    record_audit_log(
        db,
        company_id=current_user.company_id,
        entity_type="TASK",
        entity_id=task.id,
        user_id=current_user.id,
        action="TASK_CREATED",
        payload={"title": task.title, "project_id": str(project.id)},
    )
    if task.assignee_id is not None:
        record_audit_log(
            db,
            company_id=current_user.company_id,
            entity_type="TASK",
            entity_id=task.id,
            user_id=current_user.id,
            action="TASK_ASSIGNED",
            payload={"assignee_id": str(task.assignee_id)},
        )

    await db.commit()
    reloaded = await get_task_for_user(db, task.id, current_user)
    return (await serialize_tasks(db, current_user.company_id, [reloaded]))[0]


async def update_task(
    db: AsyncSession, task: Task, current_user: User, data: TaskUpdateRequest
) -> TaskResponse:
    fields_set = data.model_fields_set
    if "assignee_id" in fields_set:
        await _validate_assignee(db, current_user.company_id, data.assignee_id)
        if task.assignee_id != data.assignee_id:
            task.assignee_id = data.assignee_id
            record_audit_log(
                db,
                company_id=current_user.company_id,
                entity_type="TASK",
                entity_id=task.id,
                user_id=current_user.id,
                action="TASK_ASSIGNED",
                payload={"assignee_id": str(data.assignee_id) if data.assignee_id else None},
            )

    if data.title is not None:
        task.title = data.title.strip()
    if "description" in fields_set:
        task.description = data.description
    if "deadline" in fields_set:
        task.deadline = data.deadline

    if data.requirements is not None:
        if task.requirements is None:
            task.requirements = TaskRequirement(
                task_id=task.id,
                min_photos=data.requirements.min_photos,
                require_document=data.requirements.require_document,
                checklist_template=[
                    item.strip()
                    for item in data.requirements.checklist_template
                    if item.strip()
                ],
            )
            db.add(task.requirements)
        else:
            task.requirements.min_photos = data.requirements.min_photos
            task.requirements.require_document = data.requirements.require_document
            task.requirements.checklist_template = [
                item.strip()
                for item in data.requirements.checklist_template
                if item.strip()
            ]

    await db.commit()
    reloaded = await get_task_for_user(db, task.id, current_user)
    return (await serialize_tasks(db, current_user.company_id, [reloaded]))[0]


async def transition_task_to_in_progress(
    db: AsyncSession, task: Task, current_user: User
) -> TaskResponse:
    allowed = ALLOWED_DIRECT_TRANSITIONS.get(task.status, set())
    if "IN_PROGRESS" not in allowed:
        raise AppError(
            code="INVALID_STATUS_TRANSITION",
            message=f"Невозможен переход из статуса {task.status} в IN_PROGRESS",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    old_status = task.status
    task.status = "IN_PROGRESS"
    record_audit_log(
        db,
        company_id=current_user.company_id,
        entity_type="TASK",
        entity_id=task.id,
        user_id=current_user.id,
        action="TASK_STATUS_CHANGED",
        payload={"from": old_status, "to": "IN_PROGRESS"},
    )
    await db.commit()
    reloaded = await get_task_for_user(db, task.id, current_user)
    return (await serialize_tasks(db, current_user.company_id, [reloaded]))[0]


async def get_task_audit_logs(
    db: AsyncSession, company_id: UUID, task_id: UUID
) -> list[AuditLogResponse]:
    res = await db.execute(
        select(AuditLog)
        .where(
            AuditLog.company_id == company_id,
            AuditLog.entity_type == "TASK",
            AuditLog.entity_id == task_id,
        )
        .order_by(AuditLog.created_at.desc())
    )
    logs = res.scalars().all()
    user_ids = {log.user_id for log in logs if log.user_id is not None}
    user_names = await _load_user_names(db, company_id, user_ids)
    return [
        AuditLogResponse(
            id=log.id,
            entity_type=log.entity_type,
            entity_id=log.entity_id,
            user_id=log.user_id,
            user_name=user_names.get(log.user_id) if log.user_id else None,
            action=log.action,
            payload=log.payload,
            created_at=log.created_at,
        )
        for log in logs
    ]
