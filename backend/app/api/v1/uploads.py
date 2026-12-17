from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.schemas.upload import PresignUploadRequest, PresignUploadResponse
from app.services import s3_service, task_service

router = APIRouter(prefix="/uploads", tags=["Uploads"])


@router.post("/presign", response_model=PresignUploadResponse)
async def presign_upload(
    payload: PresignUploadRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PresignUploadResponse:
    """Generate a presigned S3 PUT URL for direct client-to-S3 file upload."""
    task = await task_service.get_task_for_user(db, payload.task_id, current_user)
    upload_url, file_key, file_type = s3_service.create_presigned_put(
        company_id=current_user.company_id,
        task_id=task.id,
        mime_type=payload.mime_type,
        size_bytes=payload.size_bytes,
    )
    return PresignUploadResponse(
        upload_url=upload_url,
        file_key=file_key,
        file_type=file_type,
    )
