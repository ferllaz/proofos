import uuid
from typing import Literal
from uuid import UUID

import boto3
from botocore.client import BaseClient
from botocore.config import Config
from fastapi import status

from app.core.config import get_settings
from app.core.exceptions import AppError

ALLOWED_MIME_TYPES: dict[str, tuple[Literal["PHOTO", "DOCUMENT"], str, int]] = {
    "image/jpeg": ("PHOTO", "jpg", 10 * 1024 * 1024),
    "image/png": ("PHOTO", "png", 10 * 1024 * 1024),
    "image/webp": ("PHOTO", "webp", 10 * 1024 * 1024),
    "application/pdf": ("DOCUMENT", "pdf", 25 * 1024 * 1024),
}


def _get_internal_s3_client() -> BaseClient:
    settings = get_settings()
    return boto3.client(
        "s3",
        endpoint_url=settings.S3_ENDPOINT_URL,
        aws_access_key_id=settings.S3_ACCESS_KEY,
        aws_secret_access_key=settings.S3_SECRET_KEY,
        region_name=settings.S3_REGION,
        config=Config(signature_version="s3v4"),
    )


def ensure_bucket_exists() -> None:
    """Create the S3 bucket if it does not already exist."""
    settings = get_settings()
    client = _get_internal_s3_client()
    try:
        client.head_bucket(Bucket=settings.S3_BUCKET_NAME)
    except Exception:
        client.create_bucket(Bucket=settings.S3_BUCKET_NAME)


def _get_public_s3_client() -> BaseClient:
    settings = get_settings()
    endpoint = settings.S3_PUBLIC_ENDPOINT_URL or settings.S3_ENDPOINT_URL
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=settings.S3_ACCESS_KEY,
        aws_secret_access_key=settings.S3_SECRET_KEY,
        region_name=settings.S3_REGION,
        config=Config(signature_version="s3v4"),
    )


def validate_upload_metadata(
    mime_type: str, size_bytes: int
) -> tuple[Literal["PHOTO", "DOCUMENT"], str]:
    """Validate allowed MIME type and file size limit."""
    normalized = mime_type.lower().strip()
    if normalized not in ALLOWED_MIME_TYPES:
        raise AppError(
            code="UNSUPPORTED_FILE_TYPE",
            message="Недопустимый формат файла. Разрешены JPEG, PNG, WEBP и PDF",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"mime_type": mime_type},
        )
    file_type, ext, max_size = ALLOWED_MIME_TYPES[normalized]
    if size_bytes > max_size:
        max_mb = max_size // (1024 * 1024)
        raise AppError(
            code="FILE_TOO_LARGE",
            message=f"Файл превышает допустимый размер ({max_mb} МБ)",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"max_bytes": max_size, "size_bytes": size_bytes},
        )
    return file_type, ext


def create_presigned_put(
    *,
    company_id: UUID,
    task_id: UUID,
    mime_type: str,
    size_bytes: int,
) -> tuple[str, str, Literal["PHOTO", "DOCUMENT"]]:
    """Generate a presigned S3 PUT URL and scoped file_key."""
    settings = get_settings()
    file_type, ext = validate_upload_metadata(mime_type, size_bytes)
    file_key = f"companies/{company_id}/tasks/{task_id}/{uuid.uuid4()}.{ext}"

    client = _get_public_s3_client()
    upload_url = client.generate_presigned_url(
        ClientMethod="put_object",
        Params={
            "Bucket": settings.S3_BUCKET_NAME,
            "Key": file_key,
            "ContentType": mime_type,
        },
        ExpiresIn=settings.S3_PRESIGN_EXPIRES_SECONDS,
    )
    return upload_url, file_key, file_type


def create_presigned_get(file_key: str) -> str:
    """Generate a short-lived presigned GET URL for viewing a private proof file."""
    settings = get_settings()
    client = _get_public_s3_client()
    return client.generate_presigned_url(
        ClientMethod="get_object",
        Params={
            "Bucket": settings.S3_BUCKET_NAME,
            "Key": file_key,
        },
        ExpiresIn=settings.S3_PRESIGN_EXPIRES_SECONDS,
    )
