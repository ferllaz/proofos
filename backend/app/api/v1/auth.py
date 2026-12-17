from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.company import Company
from app.models.user import User
from app.schemas.auth import (
    AcceptInviteRequest,
    AuthMeResponse,
    AuthSessionResponse,
    CompanyResponse,
    LoginRequest,
    RefreshRequest,
    RegisterCompanyRequest,
    TokenResponse,
    UserResponse,
)
from app.schemas.user import InviteInfoResponse
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post(
    "/register",
    response_model=AuthSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register_company(
    payload: RegisterCompanyRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthSessionResponse:
    """Register a new company and its initial ADMIN user."""
    return await auth_service.register_company(db, payload)


@router.post("/login", response_model=AuthSessionResponse)
async def login(
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthSessionResponse:
    """Authenticate user by email and password."""
    return await auth_service.authenticate_user(db, payload)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(
    payload: RefreshRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """Issue a new access/refresh token pair using a valid refresh token."""
    return await auth_service.refresh_user_tokens(db, payload.refresh_token)


@router.get("/me", response_model=AuthMeResponse)
async def get_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AuthMeResponse:
    """Return current authenticated user and company."""
    res = await db.execute(select(Company).where(Company.id == current_user.company_id))
    company = res.scalar_one()
    return AuthMeResponse(
        user=UserResponse.model_validate(current_user),
        company=CompanyResponse.model_validate(company),
    )


@router.get("/invites/{token}", response_model=InviteInfoResponse)
async def get_invite(
    token: str,
    db: AsyncSession = Depends(get_db),
) -> InviteInfoResponse:
    """Inspect a public invite token before registration."""
    return await auth_service.get_invite_info(db, token)


@router.post(
    "/invites/{token}/accept",
    response_model=AuthSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def accept_invite(
    token: str,
    payload: AcceptInviteRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthSessionResponse:
    """Accept an invitation token and create a user account in the company."""
    return await auth_service.accept_invite(db, token, payload)
