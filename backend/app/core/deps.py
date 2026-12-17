from collections.abc import Callable
from uuid import UUID

from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import decode_token
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Resolve and validate the authenticated active user from the Bearer JWT."""
    if not credentials or not credentials.credentials:
        raise AppError(
            code="UNAUTHORIZED",
            message="Требуется авторизация",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    payload = decode_token(credentials.credentials)
    if not payload or payload.get("type") != "access":
        raise AppError(
            code="INVALID_TOKEN",
            message="Недействительный или истёкший токен доступа",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    try:
        user_id = UUID(str(payload.get("sub")))
        company_id = UUID(str(payload.get("company_id")))
    except (ValueError, TypeError):
        raise AppError(
            code="INVALID_TOKEN",
            message="Некорректные данные токена",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    stmt = select(User).where(
        User.id == user_id,
        User.company_id == company_id,
        User.is_active.is_(True),
    )
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if user is None:
        raise AppError(
            code="UNAUTHORIZED",
            message="Пользователь не найден или деактивирован",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    return user


def require_roles(*allowed_roles: str) -> Callable[..., User]:
    """Dependency factory enforcing RBAC role membership."""

    async def role_dependency(
        current_user: User = Depends(get_current_user),
    ) -> User:
        if current_user.role not in allowed_roles:
            raise AppError(
                code="FORBIDDEN",
                message="Недостаточно прав для выполнения этого действия",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return current_user

    return role_dependency
