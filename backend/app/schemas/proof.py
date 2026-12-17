from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ProofFileInput(BaseModel):
    file_key: str = Field(min_length=1, max_length=512)
    file_type: Literal["PHOTO", "DOCUMENT"]
    mime_type: str = Field(min_length=3, max_length=100)
    size_bytes: int = Field(gt=0)


class ChecklistItemSchema(BaseModel):
    label: str = Field(min_length=1, max_length=500)
    checked: bool
    note: str | None = Field(default=None, max_length=500)


class CreateSubmissionRequest(BaseModel):
    comment: str | None = Field(default=None, max_length=2000)
    files: list[ProofFileInput] = Field(default_factory=list)
    checklist_items: list[ChecklistItemSchema] = Field(default_factory=list)


class ReviewSubmissionRequest(BaseModel):
    action: Literal["APPROVE", "REJECT"]
    reviewer_comment: str | None = Field(default=None, max_length=2000)


class ProofFileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    file_key: str
    file_url: str
    file_type: str
    mime_type: str
    size_bytes: int


class ChecklistResultResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    items: list[ChecklistItemSchema]


class ProofSubmissionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    task_id: UUID
    submitted_by_id: UUID
    submitted_by_name: str | None = None
    comment: str | None
    status: str
    reviewer_id: UUID | None
    reviewer_name: str | None = None
    reviewer_comment: str | None
    created_at: datetime
    reviewed_at: datetime | None
    files: list[ProofFileResponse] = Field(default_factory=list)
    checklist_result: ChecklistResultResponse | None = None
