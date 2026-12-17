from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_roles
from app.core.exceptions import AppError
from app.models.invite import Invite
from app.models.user import User
from app.schemas.user import (
    CreateInviteRequest,
    InviteResponse,
    TeamMemberResponse,
    UpdateMemberStatusRequest,
)
from app.services import auth_service

router = APIRouter(prefix="/team", tags=["Team"])


@router.get("/members", response_model=list[TeamMemberResponse])
async def list_members(
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> list[TeamMemberResponse]:
    """List all users belonging to the current user's company."""
    result = await db.execute(
        select(User)
        .where(User.company_id == current_user.company_id)
        .order_by(User.created_at.desc())
    )
    members = result.scalars().all()
    return [TeamMemberResponse.model_validate(m) for m in members]


@router.patch("/members/{member_id}", response_model=TeamMemberResponse)
async def update_member_status(
    member_id: UUID,
    payload: UpdateMemberStatusRequest,
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> TeamMemberResponse:
    """Activate or deactivate a company member."""
    if member_id == current_user.id and not payload.is_active:
        raise AppError(
            code="CANNOT_DEACTIVATE_SELF",
            message="Нельзя деактивировать собственную учётную запись",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    result = await db.execute(
        select(User).where(
            User.id == member_id,
            User.company_id == current_user.company_id,
        )
    )
    member = result.scalar_one_or_none()
    if member is None:
        raise AppError(
            code="MEMBER_NOT_FOUND",
            message="Сотрудник не найден",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    member.is_active = payload.is_active
    await db.commit()
    await db.refresh(member)
    return TeamMemberResponse.model_validate(member)


@router.get("/invites", response_model=list[InviteResponse])
async def list_invites(
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> list[InviteResponse]:
    """List invitations created for the current company."""
    result = await db.execute(
        select(Invite)
        .where(Invite.company_id == current_user.company_id)
        .order_by(Invite.expires_at.desc())
    )
    invites = result.scalars().all()
    return [InviteResponse.model_validate(i) for i in invites]


@router.post(
    "/invites",
    response_model=InviteResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_invite(
    payload: CreateInviteRequest,
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> InviteResponse:
    """Create a single-use invitation link for a new employee or contractor."""
    invite = await auth_service.create_company_invite(
        db,
        company_id=current_user.company_id,
        role=payload.role,
        expires_hours=payload.expires_hours,
    )
    return InviteResponse.model_validate(invite)
