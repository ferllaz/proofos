from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import AuditLogResponse
from app.schemas.proof import ProofSubmissionResponse


class TaskRequirementPayload(BaseModel):
    min_photos: int = Field(default=0, ge=0, le=50)
    require_document: bool = False
    checklist_template: list[str] = Field(default_factory=list)


class TaskRequirementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    task_id: UUID
    min_photos: int
    require_document: bool
    checklist_template: list[str]


class TaskCreateRequest(BaseModel):
    project_id: UUID
    assignee_id: UUID | None = None
    title: str = Field(min_length=2, max_length=255)
    description: str | None = None
    deadline: datetime | None = None
    requirements: TaskRequirementPayload = Field(default_factory=TaskRequirementPayload)


class TaskUpdateRequest(BaseModel):
    assignee_id: UUID | None = None
    title: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = None
    deadline: datetime | None = None
    requirements: TaskRequirementPayload | None = None


class TaskStartRequest(BaseModel):
    status: Literal["IN_PROGRESS"] = "IN_PROGRESS"


class TaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    company_id: UUID
    assignee_id: UUID | None
    creator_id: UUID
    title: str
    description: str | None
    status: str
    deadline: datetime | None
    created_at: datetime
    project_title: str | None = None
    assignee_name: str | None = None
    creator_name: str | None = None
    requirements: TaskRequirementResponse | None = None


class TaskDetailResponse(BaseModel):
    task: TaskResponse
    submissions: list[ProofSubmissionResponse]
    audit_logs: list[AuditLogResponse]
