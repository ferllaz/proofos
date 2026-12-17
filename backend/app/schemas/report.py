from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.schemas.task import TaskResponse


class DashboardStatsResponse(BaseModel):
    total_tasks: int
    todo_count: int
    in_progress_count: int
    in_review_count: int
    rework_count: int
    done_count: int
    overdue_count: int
    review_queue: list[TaskResponse]


class ReportRowResponse(BaseModel):
    task_id: UUID
    task_title: str
    project_id: UUID
    project_title: str
    assignee_id: UUID | None
    assignee_name: str | None
    status: str
    deadline: datetime | None
    created_at: datetime
    submissions_count: int
