import csv
import io
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.project import Project
from app.models.proof import ProofSubmission
from app.models.task import Task
from app.models.user import User
from app.schemas.report import DashboardStatsResponse, ReportRowResponse
from app.services.task_service import serialize_tasks


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


async def get_dashboard_stats(
    db: AsyncSession, company_id: UUID
) -> DashboardStatsResponse:
    res = await db.execute(
        select(Task)
        .options(selectinload(Task.requirements))
        .where(Task.company_id == company_id)
        .order_by(Task.created_at.desc())
    )
    tasks = list(res.scalars().all())
    now = datetime.now(timezone.utc)

    counts = {
        "TODO": 0,
        "IN_PROGRESS": 0,
        "IN_REVIEW": 0,
        "REWORK": 0,
        "DONE": 0,
    }
    overdue = 0
    review_tasks: list[Task] = []

    for t in tasks:
        if t.status in counts:
            counts[t.status] += 1
        if t.status == "IN_REVIEW":
            review_tasks.append(t)
        if t.deadline is not None and t.status != "DONE" and _as_utc(t.deadline) < now:
            overdue += 1

    review_queue = await serialize_tasks(db, company_id, review_tasks)
    return DashboardStatsResponse(
        total_tasks=len(tasks),
        todo_count=counts["TODO"],
        in_progress_count=counts["IN_PROGRESS"],
        in_review_count=counts["IN_REVIEW"],
        rework_count=counts["REWORK"],
        done_count=counts["DONE"],
        overdue_count=overdue,
        review_queue=review_queue,
    )


async def get_report_rows(
    db: AsyncSession,
    *,
    company_id: UUID,
    project_id: UUID | None = None,
    assignee_id: UUID | None = None,
    status: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> list[ReportRowResponse]:
    stmt = select(Task).where(Task.company_id == company_id)
    if project_id is not None:
        stmt = stmt.where(Task.project_id == project_id)
    if assignee_id is not None:
        stmt = stmt.where(Task.assignee_id == assignee_id)
    if status is not None:
        stmt = stmt.where(Task.status == status)
    if date_from is not None:
        stmt = stmt.where(Task.created_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(Task.created_at <= date_to)

    stmt = stmt.order_by(Task.created_at.desc())
    tasks = list((await db.execute(stmt)).scalars().all())
    if not tasks:
        return []

    project_ids = {t.project_id for t in tasks}
    user_ids = {t.assignee_id for t in tasks if t.assignee_id is not None}
    task_ids = [t.id for t in tasks]

    proj_res = await db.execute(
        select(Project.id, Project.title).where(
            Project.company_id == company_id, Project.id.in_(project_ids)
        )
    )
    proj_map = {r.id: r.title for r in proj_res.all()}

    user_map: dict[UUID, str] = {}
    if user_ids:
        usr_res = await db.execute(
            select(User.id, User.name).where(
                User.company_id == company_id, User.id.in_(user_ids)
            )
        )
        user_map = {r.id: r.name for r in usr_res.all()}

    sub_res = await db.execute(
        select(ProofSubmission.task_id, func.count(ProofSubmission.id))
        .where(ProofSubmission.task_id.in_(task_ids))
        .group_by(ProofSubmission.task_id)
    )
    sub_counts = {row[0]: int(row[1]) for row in sub_res.all()}

    return [
        ReportRowResponse(
            task_id=t.id,
            task_title=t.title,
            project_id=t.project_id,
            project_title=proj_map.get(t.project_id, ""),
            assignee_id=t.assignee_id,
            assignee_name=user_map.get(t.assignee_id) if t.assignee_id else None,
            status=t.status,
            deadline=t.deadline,
            created_at=t.created_at,
            submissions_count=sub_counts.get(t.id, 0),
        )
        for t in tasks
    ]


def build_csv_report(rows: list[ReportRowResponse]) -> str:
    """Serialize report rows to UTF-8 CSV with BOM for Excel compatibility."""
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "ID задачи",
            "Задача",
            "Проект",
            "Исполнитель",
            "Статус",
            "Дедлайн",
            "Создана",
            "Отправок на проверку",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                str(row.task_id),
                row.task_title,
                row.project_title,
                row.assignee_name or "Не назначен",
                row.status,
                row.deadline.isoformat() if row.deadline else "",
                row.created_at.isoformat(),
                row.submissions_count,
            ]
        )
    return "\ufeff" + buffer.getvalue()
