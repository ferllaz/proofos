from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_roles
from app.models.user import User
from app.schemas.report import DashboardStatsResponse, ReportRowResponse
from app.services import report_service

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/dashboard", response_model=DashboardStatsResponse)
async def get_dashboard(
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> DashboardStatsResponse:
    """Return status counters, overdue count, and IN_REVIEW queue for managers."""
    return await report_service.get_dashboard_stats(db, current_user.company_id)


@router.get("/tasks", response_model=list[ReportRowResponse])
async def get_task_reports(
    project_id: UUID | None = Query(default=None),
    assignee_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> list[ReportRowResponse]:
    """Return filtered task report rows for the current company."""
    return await report_service.get_report_rows(
        db,
        company_id=current_user.company_id,
        project_id=project_id,
        assignee_id=assignee_id,
        status=status_filter,
        date_from=date_from,
        date_to=date_to,
    )


@router.get("/export")
async def export_task_reports_csv(
    project_id: UUID | None = Query(default=None),
    assignee_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    current_user: User = Depends(require_roles("ADMIN", "MANAGER")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Export filtered task report rows as a UTF-8 CSV file."""
    rows = await report_service.get_report_rows(
        db,
        company_id=current_user.company_id,
        project_id=project_id,
        assignee_id=assignee_id,
        status=status_filter,
        date_from=date_from,
        date_to=date_to,
    )
    csv_content = report_service.build_csv_report(rows)
    return Response(
        content=csv_content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="proofos-report.csv"'},
    )
