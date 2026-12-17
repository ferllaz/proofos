from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.models.task import Task
from app.models.user import User
from app.schemas.proof import (
    CreateSubmissionRequest,
    ProofSubmissionResponse,
    ReviewSubmissionRequest,
)
from app.schemas.task import (
    TaskCreateRequest,
    TaskDetailResponse,
    TaskResponse,
    TaskUpdateRequest,
)
from app.services import proof_service, task_service

router = APIRouter(prefix="/tasks", tags=["Tasks"])


@router.get("", response_model=list[TaskResponse])
async def list_tasks(
    project_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    assignee_id: UUID | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[TaskResponse]:
    """List tasks in the company (workers see only tasks assigned to them)."""
    stmt = (
        select(Task)
        .options(selectinload(Task.requirements))
        .where(Task.company_id == current_user.company_id)
    )
    if project_id is not None:
        stmt = stmt.where(Task.project_id == project_id)
    if status_filter is not None:
        stmt = stmt.where(Task.status == status_filter)

    if current_user.role == "WORKER":
        stmt = stmt.where(Task.assignee_id == current_user.id)
    elif assignee_id is not None:
        stmt = stmt.where(Task.assignee_id == assignee_id)

    stmt = stmt.order_by(Task.created_at.desc())
    tasks = list((await db.execute(stmt)).scalars().all())
    return await task_service.serialize_tasks(db, current_user.company_id, tasks)


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: TaskCreateRequest,
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    """Create a task with proof requirements inside a project."""
    return await task_service.create_task(db, current_user, payload)


@router.get("/{task_id}", response_model=TaskDetailResponse)
async def get_task_detail(
    task_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskDetailResponse:
    """Get task details, proof submissions, and audit log history."""
    task = await task_service.get_task_for_user(db, task_id, current_user)
    serialized_task = (
        await task_service.serialize_tasks(db, current_user.company_id, [task])
    )[0]
    submissions = await proof_service.list_task_submissions(
        db, current_user.company_id, task.id
    )
    audit_logs = await task_service.get_task_audit_logs(
        db, current_user.company_id, task.id
    )
    return TaskDetailResponse(
        task=serialized_task,
        submissions=submissions,
        audit_logs=audit_logs,
    )


@router.patch("/{task_id}", response_model=TaskResponse)
async def update_task(
    task_id: UUID,
    payload: TaskUpdateRequest,
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    """Update task details, assignee, or proof requirements."""
    task = await task_service.get_task_for_user(db, task_id, current_user)
    return await task_service.update_task(db, task, current_user, payload)


@router.post("/{task_id}/start", response_model=TaskResponse)
async def start_task(
    task_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    """Transition a task from TODO to IN_PROGRESS."""
    task = await task_service.get_task_for_user(db, task_id, current_user)
    return await task_service.transition_task_to_in_progress(db, task, current_user)


@router.post(
    "/{task_id}/submissions",
    response_model=ProofSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def submit_proof(
    task_id: UUID,
    payload: CreateSubmissionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProofSubmissionResponse:
    """Submit proof files and checklist results and transition task to IN_REVIEW."""
    task = await task_service.get_task_for_user(db, task_id, current_user)
    return await proof_service.submit_proof(db, task, current_user, payload)


@router.post("/{task_id}/review", response_model=ProofSubmissionResponse)
async def review_task(
    task_id: UUID,
    payload: ReviewSubmissionRequest,
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> ProofSubmissionResponse:
    """Approve (DONE) or reject (REWORK) a task in IN_REVIEW status."""
    task = await task_service.get_task_for_user(db, task_id, current_user)
    return await proof_service.review_task_submission(db, task, current_user, payload)
