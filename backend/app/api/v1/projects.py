from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.exceptions import AppError
from app.models.project import Project
from app.models.task import Task
from app.models.user import User
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectResponse,
    ProjectUpdateRequest,
)

router = APIRouter(prefix="/projects", tags=["Projects"])


async def _attach_project_counts(
    db: AsyncSession, company_id: UUID, projects: list[Project]
) -> list[ProjectResponse]:
    if not projects:
        return []
    proj_ids = [p.id for p in projects]
    total_res = await db.execute(
        select(Task.project_id, func.count(Task.id))
        .where(Task.company_id == company_id, Task.project_id.in_(proj_ids))
        .group_by(Task.project_id)
    )
    total_map = {row[0]: int(row[1]) for row in total_res.all()}

    done_res = await db.execute(
        select(Task.project_id, func.count(Task.id))
        .where(
            Task.company_id == company_id,
            Task.project_id.in_(proj_ids),
            Task.status == "DONE",
        )
        .group_by(Task.project_id)
    )
    done_map = {row[0]: int(row[1]) for row in done_res.all()}

    return [
        ProjectResponse(
            id=p.id,
            company_id=p.company_id,
            title=p.title,
            address=p.address,
            status=p.status,
            created_at=p.created_at,
            tasks_count=total_map.get(p.id, 0),
            done_count=done_map.get(p.id, 0),
        )
        for p in projects
    ]


@router.get("", response_model=list[ProjectResponse])
async def list_projects(
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ProjectResponse]:
    """List projects accessible to the current user within their company."""
    stmt = select(Project).where(Project.company_id == current_user.company_id)
    if status_filter is not None:
        stmt = stmt.where(Project.status == status_filter)

    if current_user.role == "WORKER":
        assigned_proj_ids = (
            select(Task.project_id)
            .where(
                Task.company_id == current_user.company_id,
                Task.assignee_id == current_user.id,
            )
            .distinct()
        )
        stmt = stmt.where(Project.id.in_(assigned_proj_ids))

    stmt = stmt.order_by(Project.created_at.desc())
    projects = list((await db.execute(stmt)).scalars().all())
    return await _attach_project_counts(db, current_user.company_id, projects)


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project(
    payload: ProjectCreateRequest,
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    """Create a new project in the current company."""
    project = Project(
        company_id=current_user.company_id,
        title=payload.title.strip(),
        address=payload.address.strip() if payload.address else None,
        status="ACTIVE",
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return (await _attach_project_counts(db, current_user.company_id, [project]))[0]


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    """Get a single project by ID within the current company."""
    res = await db.execute(
        select(Project).where(
            Project.id == project_id,
            Project.company_id == current_user.company_id,
        )
    )
    project = res.scalar_one_or_none()
    if project is None:
        raise AppError(
            code="PROJECT_NOT_FOUND",
            message="Проект не найден",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if current_user.role == "WORKER":
        has_task = await db.execute(
            select(Task.id)
            .where(
                Task.project_id == project.id,
                Task.company_id == current_user.company_id,
                Task.assignee_id == current_user.id,
            )
            .limit(1)
        )
        if has_task.scalar_one_or_none() is None:
            raise AppError(
                code="FORBIDDEN",
                message="Нет доступа к этому проекту",
                status_code=status.HTTP_403_FORBIDDEN,
            )

    return (await _attach_project_counts(db, current_user.company_id, [project]))[0]


@router.patch("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: UUID,
    payload: ProjectUpdateRequest,
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    """Update or archive a project."""
    res = await db.execute(
        select(Project).where(
            Project.id == project_id,
            Project.company_id == current_user.company_id,
        )
    )
    project = res.scalar_one_or_none()
    if project is None:
        raise AppError(
            code="PROJECT_NOT_FOUND",
            message="Проект не найден",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if payload.title is not None:
        project.title = payload.title.strip()
    if "address" in payload.model_fields_set:
        project.address = payload.address.strip() if payload.address else None
    if payload.status is not None:
        project.status = payload.status

    await db.commit()
    await db.refresh(project)
    return (await _attach_project_counts(db, current_user.company_id, [project]))[0]
