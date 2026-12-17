from datetime import datetime, timezone
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import AppError
from app.models.proof import ChecklistResult, ProofFile, ProofSubmission
from app.models.task import Task
from app.models.user import User
from app.schemas.proof import (
    ChecklistItemSchema,
    ChecklistResultResponse,
    CreateSubmissionRequest,
    ProofFileResponse,
    ProofSubmissionResponse,
    ReviewSubmissionRequest,
)
from app.services.audit_service import record_audit_log
from app.services.s3_service import create_presigned_get, validate_upload_metadata


async def _load_user_names(
    db: AsyncSession, company_id: UUID, user_ids: set[UUID]
) -> dict[UUID, str]:
    if not user_ids:
        return {}
    res = await db.execute(
        select(User.id, User.name).where(
            User.company_id == company_id,
            User.id.in_(user_ids),
        )
    )
    return {row.id: row.name for row in res.all()}


def _serialize_submission(
    sub: ProofSubmission,
    user_names: dict[UUID, str],
) -> ProofSubmissionResponse:
    files = [
        ProofFileResponse(
            id=f.id,
            file_key=f.file_key,
            file_url=create_presigned_get(f.file_key),
            file_type=f.file_type,
            mime_type=f.mime_type,
            size_bytes=f.size_bytes,
        )
        for f in sub.files
    ]
    checklist = None
    if sub.checklist_result is not None:
        checklist = ChecklistResultResponse(
            id=sub.checklist_result.id,
            items=[ChecklistItemSchema(**item) for item in sub.checklist_result.items],
        )
    return ProofSubmissionResponse(
        id=sub.id,
        task_id=sub.task_id,
        submitted_by_id=sub.submitted_by_id,
        submitted_by_name=user_names.get(sub.submitted_by_id),
        comment=sub.comment,
        status=sub.status,
        reviewer_id=sub.reviewer_id,
        reviewer_name=user_names.get(sub.reviewer_id) if sub.reviewer_id else None,
        reviewer_comment=sub.reviewer_comment,
        created_at=sub.created_at,
        reviewed_at=sub.reviewed_at,
        files=files,
        checklist_result=checklist,
    )


async def list_task_submissions(
    db: AsyncSession, company_id: UUID, task_id: UUID
) -> list[ProofSubmissionResponse]:
    res = await db.execute(
        select(ProofSubmission)
        .options(
            selectinload(ProofSubmission.files),
            selectinload(ProofSubmission.checklist_result),
        )
        .where(ProofSubmission.task_id == task_id)
        .order_by(ProofSubmission.created_at.desc())
    )
    subs = list(res.scalars().all())
    user_ids: set[UUID] = set()
    for s in subs:
        user_ids.add(s.submitted_by_id)
        if s.reviewer_id:
            user_ids.add(s.reviewer_id)
    user_names = await _load_user_names(db, company_id, user_ids)
    return [_serialize_submission(s, user_names) for s in subs]


async def submit_proof(
    db: AsyncSession,
    task: Task,
    current_user: User,
    data: CreateSubmissionRequest,
) -> ProofSubmissionResponse:
    if task.status not in {"IN_PROGRESS", "REWORK"}:
        raise AppError(
            code="INVALID_STATUS_TRANSITION",
            message=f"Нельзя отправить отчёт на проверку из статуса {task.status}",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    expected_prefix = f"companies/{current_user.company_id}/tasks/{task.id}/"
    photos_count = 0
    docs_count = 0

    for file_item in data.files:
        if not file_item.file_key.startswith(expected_prefix):
            raise AppError(
                code="INVALID_FILE_KEY",
                message="Передан недопустимый ключ файла для данной задачи",
                status_code=status.HTTP_400_BAD_REQUEST,
                details={"file_key": file_item.file_key},
            )
        detected_type, _ = validate_upload_metadata(
            file_item.mime_type, file_item.size_bytes
        )
        if detected_type != file_item.file_type:
            raise AppError(
                code="FILE_TYPE_MISMATCH",
                message="Тип файла не соответствует MIME-типу",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if file_item.file_type == "PHOTO":
            photos_count += 1
        else:
            docs_count += 1

    req = task.requirements
    if req is not None:
        if photos_count < req.min_photos:
            raise AppError(
                code="VALIDATION_ERROR",
                message=f"Необходимо прикрепить минимум {req.min_photos} фотографий",
                status_code=status.HTTP_400_BAD_REQUEST,
                details={"required_photos": req.min_photos, "actual_photos": photos_count},
            )
        if req.require_document and docs_count < 1:
            raise AppError(
                code="VALIDATION_ERROR",
                message="Необходимо прикрепить подтверждающий документ (PDF)",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if req.checklist_template:
            checked_by_label = {
                item.label.strip(): item.checked for item in data.checklist_items
            }
            missing_or_unchecked = [
                label
                for label in req.checklist_template
                if not checked_by_label.get(label.strip(), False)
            ]
            if missing_or_unchecked:
                raise AppError(
                    code="VALIDATION_ERROR",
                    message="Необходимо отметить все пункты чек-листа",
                    status_code=status.HTTP_400_BAD_REQUEST,
                    details={"unchecked_items": missing_or_unchecked},
                )

    submission = ProofSubmission(
        task_id=task.id,
        submitted_by_id=current_user.id,
        comment=data.comment,
        status="PENDING",
    )
    db.add(submission)
    await db.flush()

    for file_item in data.files:
        db.add(
            ProofFile(
                submission_id=submission.id,
                file_key=file_item.file_key,
                file_url=file_item.file_key,
                file_type=file_item.file_type,
                mime_type=file_item.mime_type,
                size_bytes=file_item.size_bytes,
            )
        )

    db.add(
        ChecklistResult(
            submission_id=submission.id,
            items=[item.model_dump() for item in data.checklist_items],
        )
    )

    old_status = task.status
    task.status = "IN_REVIEW"

    record_audit_log(
        db,
        company_id=current_user.company_id,
        entity_type="TASK",
        entity_id=task.id,
        user_id=current_user.id,
        action="PROOF_SUBMITTED",
        payload={"submission_id": str(submission.id), "files_count": len(data.files)},
    )
    record_audit_log(
        db,
        company_id=current_user.company_id,
        entity_type="TASK",
        entity_id=task.id,
        user_id=current_user.id,
        action="TASK_STATUS_CHANGED",
        payload={"from": old_status, "to": "IN_REVIEW"},
    )

    await db.commit()

    subs = await list_task_submissions(db, current_user.company_id, task.id)
    return next(s for s in subs if s.id == submission.id)


async def review_task_submission(
    db: AsyncSession,
    task: Task,
    current_user: User,
    data: ReviewSubmissionRequest,
) -> ProofSubmissionResponse:
    if task.status != "IN_REVIEW":
        raise AppError(
            code="INVALID_STATUS_TRANSITION",
            message=f"Приёмка возможна только для задач в статусе IN_REVIEW (текущий: {task.status})",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if data.action == "REJECT" and not (data.reviewer_comment and data.reviewer_comment.strip()):
        raise AppError(
            code="COMMENT_REQUIRED",
            message="При возврате на доработку необходимо указать комментарий",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    res = await db.execute(
        select(ProofSubmission)
        .where(
            ProofSubmission.task_id == task.id,
            ProofSubmission.status == "PENDING",
        )
        .order_by(ProofSubmission.created_at.desc())
    )
    submission = res.scalars().first()
    if submission is None:
        raise AppError(
            code="SUBMISSION_NOT_FOUND",
            message="Не найдена отправка на проверку",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    now = datetime.now(timezone.utc)
    submission.reviewer_id = current_user.id
    submission.reviewer_comment = (
        data.reviewer_comment.strip() if data.reviewer_comment else None
    )
    submission.reviewed_at = now

    if data.action == "APPROVE":
        submission.status = "APPROVED"
        task.status = "DONE"
        audit_action = "PROOF_APPROVED"
    else:
        submission.status = "REJECTED"
        task.status = "REWORK"
        audit_action = "PROOF_REJECTED"

    record_audit_log(
        db,
        company_id=current_user.company_id,
        entity_type="TASK",
        entity_id=task.id,
        user_id=current_user.id,
        action=audit_action,
        payload={
            "submission_id": str(submission.id),
            "comment": submission.reviewer_comment,
        },
    )
    record_audit_log(
        db,
        company_id=current_user.company_id,
        entity_type="TASK",
        entity_id=task.id,
        user_id=current_user.id,
        action="TASK_STATUS_CHANGED",
        payload={"from": "IN_REVIEW", "to": task.status},
    )

    await db.commit()

    subs = await list_task_submissions(db, current_user.company_id, task.id)
    return next(s for s in subs if s.id == submission.id)
