from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit_log import AuditLog


def record_audit_log(
    db: AsyncSession,
    *,
    company_id: UUID,
    entity_type: str,
    entity_id: UUID,
    user_id: UUID | None,
    action: str,
    payload: dict[str, Any] | None = None,
) -> AuditLog:
    """Add an AuditLog entry to the current SQLAlchemy transaction."""
    entry = AuditLog(
        company_id=company_id,
        entity_type=entity_type,
        entity_id=entity_id,
        user_id=user_id,
        action=action,
        payload=payload or {},
    )
    db.add(entry)
    return entry
