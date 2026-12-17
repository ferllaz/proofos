from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class CreateInviteRequest(BaseModel):
    role: Literal["MANAGER", "WORKER"] = "WORKER"
    expires_hours: int = Field(default=72, ge=1, le=720)


class InviteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    company_id: UUID
    token: str
    role: str
    expires_at: datetime
    used_at: datetime | None


class InviteInfoResponse(BaseModel):
    company_name: str
    role: str
    expires_at: datetime


class TeamMemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    phone: str | None
    name: str
    role: str
    is_active: bool
    created_at: datetime


class UpdateMemberStatusRequest(BaseModel):
    is_active: bool
