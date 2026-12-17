import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.company import Company
from app.models.invite import Invite
from app.models.user import User
from app.schemas.auth import (
    AcceptInviteRequest,
    AuthSessionResponse,
    CompanyResponse,
    LoginRequest,
    RegisterCompanyRequest,
    TokenResponse,
    UserResponse,
)
from app.schemas.user import InviteInfoResponse


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _build_session(user: User, company: Company) -> AuthSessionResponse:
    access = create_access_token(user.id, company.id, user.role)
    refresh = create_refresh_token(user.id, company.id, user.role)
    return AuthSessionResponse(
        tokens=TokenResponse(access_token=access, refresh_token=refresh),
        user=UserResponse.model_validate(user),
        company=CompanyResponse.model_validate(company),
    )


async def register_company(
    db: AsyncSession, data: RegisterCompanyRequest
) -> AuthSessionResponse:
    existing = await db.execute(select(User).where(User.email == data.email.lower()))
    if existing.scalar_one_or_none() is not None:
        raise AppError(
            code="EMAIL_ALREADY_EXISTS",
            message="Пользователь с таким email уже зарегистрирован",
            status_code=status.HTTP_409_CONFLICT,
        )

    company = Company(name=data.company_name.strip())
    db.add(company)
    await db.flush()

    user = User(
        company_id=company.id,
        email=data.email.lower(),
        phone=data.phone,
        name=data.name.strip(),
        role="ADMIN",
        password_hash=hash_password(data.password),
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(company)
    await db.refresh(user)
    return _build_session(user, company)


async def authenticate_user(
    db: AsyncSession, data: LoginRequest
) -> AuthSessionResponse:
    result = await db.execute(select(User).where(User.email == data.email.lower()))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(data.password, user.password_hash):
        raise AppError(
            code="INVALID_CREDENTIALS",
            message="Неверный email или пароль",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    if not user.is_active:
        raise AppError(
            code="USER_INACTIVE",
            message="Учётная запись деактивирована",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    company_res = await db.execute(select(Company).where(Company.id == user.company_id))
    company = company_res.scalar_one()
    return _build_session(user, company)


async def refresh_user_tokens(db: AsyncSession, refresh_token: str) -> TokenResponse:
    payload = decode_token(refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise AppError(
            code="INVALID_REFRESH_TOKEN",
            message="Недействительный или истёкший refresh-токен",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    try:
        user_id = UUID(str(payload.get("sub")))
        company_id = UUID(str(payload.get("company_id")))
    except (ValueError, TypeError):
        raise AppError(
            code="INVALID_REFRESH_TOKEN",
            message="Некорректный refresh-токен",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    result = await db.execute(
        select(User).where(
            User.id == user_id,
            User.company_id == company_id,
            User.is_active.is_(True),
        )
    )
    user = result.scalar_one_or_none()
    if user is None:
        raise AppError(
            code="UNAUTHORIZED",
            message="Пользователь не найден или деактивирован",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    return TokenResponse(
        access_token=create_access_token(user.id, user.company_id, user.role),
        refresh_token=create_refresh_token(user.id, user.company_id, user.role),
    )


async def _get_valid_invite(db: AsyncSession, token: str) -> tuple[Invite, Company]:
    result = await db.execute(select(Invite).where(Invite.token == token))
    invite = result.scalar_one_or_none()
    if invite is None:
        raise AppError(
            code="INVITE_NOT_FOUND",
            message="Приглашение не найдено",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    if invite.used_at is not None:
        raise AppError(
            code="INVITE_ALREADY_USED",
            message="Приглашение уже использовано",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if _as_utc(invite.expires_at) < datetime.now(timezone.utc):
        raise AppError(
            code="INVITE_EXPIRED",
            message="Срок действия приглашения истёк",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    company_res = await db.execute(select(Company).where(Company.id == invite.company_id))
    company = company_res.scalar_one()
    return invite, company


async def get_invite_info(db: AsyncSession, token: str) -> InviteInfoResponse:
    invite, company = await _get_valid_invite(db, token)
    return InviteInfoResponse(
        company_name=company.name,
        role=invite.role,
        expires_at=invite.expires_at,
    )


async def accept_invite(
    db: AsyncSession, token: str, data: AcceptInviteRequest
) -> AuthSessionResponse:
    invite, company = await _get_valid_invite(db, token)

    existing = await db.execute(select(User).where(User.email == data.email.lower()))
    if existing.scalar_one_or_none() is not None:
        raise AppError(
            code="EMAIL_ALREADY_EXISTS",
            message="Пользователь с таким email уже зарегистрирован",
            status_code=status.HTTP_409_CONFLICT,
        )

    user = User(
        company_id=company.id,
        email=data.email.lower(),
        phone=data.phone,
        name=data.name.strip(),
        role=invite.role,
        password_hash=hash_password(data.password),
        is_active=True,
    )
    invite.used_at = datetime.now(timezone.utc)
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return _build_session(user, company)


async def create_company_invite(
    db: AsyncSession, company_id: UUID, role: str, expires_hours: int
) -> Invite:
    invite = Invite(
        company_id=company_id,
        token=secrets.token_urlsafe(32),
        role=role,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=expires_hours),
    )
    db.add(invite)
    await db.commit()
    await db.refresh(invite)
    return invite
