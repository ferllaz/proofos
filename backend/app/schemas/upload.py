from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class PresignUploadRequest(BaseModel):
    task_id: UUID
    filename: str = Field(min_length=1, max_length=255)
    mime_type: str = Field(min_length=3, max_length=100)
    size_bytes: int = Field(gt=0)


class PresignUploadResponse(BaseModel):
    upload_url: str
    file_key: str
    file_type: Literal["PHOTO", "DOCUMENT"]
