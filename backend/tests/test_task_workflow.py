import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_full_task_and_proof_workflow(client: AsyncClient) -> None:
    # Register company and invite a worker
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "company_name": "BuildCorp",
            "name": "Manager",
            "email": "mgr@build.com",
            "password": "Password123!",
        },
    )
    mgr_headers = {
        "Authorization": f"Bearer {reg.json()['tokens']['access_token']}"
    }

    inv = await client.post(
        "/api/v1/team/invites",
        headers=mgr_headers,
        json={"role": "WORKER"},
    )
    worker_reg = await client.post(
        f"/api/v1/auth/invites/{inv.json()['token']}/accept",
        json={
            "name": "Worker",
            "email": "worker@build.com",
            "password": "Password123!",
        },
    )
    worker_id = worker_reg.json()["user"]["id"]
    worker_headers = {
        "Authorization": f"Bearer {worker_reg.json()['tokens']['access_token']}"
    }

    # Create project and task with requirements
    proj = await client.post(
        "/api/v1/projects",
        headers=mgr_headers,
        json={"title": "Object A", "address": "Main St 1"},
    )
    assert proj.status_code == 201
    project_id = proj.json()["id"]

    task_res = await client.post(
        "/api/v1/tasks",
        headers=mgr_headers,
        json={
            "project_id": project_id,
            "assignee_id": worker_id,
            "title": "Install panel",
            "requirements": {
                "min_photos": 1,
                "require_document": False,
                "checklist_template": ["Power off", "Grounding checked"],
            },
        },
    )
    assert task_res.status_code == 201
    task_id = task_res.json()["id"]
    assert task_res.json()["status"] == "TODO"

    # Cannot submit directly from TODO
    bad_submit = await client.post(
        f"/api/v1/tasks/{task_id}/submissions",
        headers=worker_headers,
        json={"files": [], "checklist_items": []},
    )
    assert bad_submit.status_code == 400

    # Start task: TODO -> IN_PROGRESS
    start_res = await client.post(
        f"/api/v1/tasks/{task_id}/start", headers=worker_headers
    )
    assert start_res.status_code == 200
    assert start_res.json()["status"] == "IN_PROGRESS"

    # Presign upload
    presign_res = await client.post(
        "/api/v1/uploads/presign",
        headers=worker_headers,
        json={
            "task_id": task_id,
            "filename": "photo.jpg",
            "mime_type": "image/jpeg",
            "size_bytes": 1024,
        },
    )
    assert presign_res.status_code == 200
    file_key = presign_res.json()["file_key"]

    # Missing checklist item -> 400
    incomplete_submit = await client.post(
        f"/api/v1/tasks/{task_id}/submissions",
        headers=worker_headers,
        json={
            "files": [
                {
                    "file_key": file_key,
                    "file_type": "PHOTO",
                    "mime_type": "image/jpeg",
                    "size_bytes": 1024,
                }
            ],
            "checklist_items": [
                {"label": "Power off", "checked": True},
                {"label": "Grounding checked", "checked": False},
            ],
        },
    )
    assert incomplete_submit.status_code == 400
    assert incomplete_submit.json()["error"]["code"] == "VALIDATION_ERROR"

    # Valid submission -> IN_REVIEW
    good_submit = await client.post(
        f"/api/v1/tasks/{task_id}/submissions",
        headers=worker_headers,
        json={
            "comment": "Done",
            "files": [
                {
                    "file_key": file_key,
                    "file_type": "PHOTO",
                    "mime_type": "image/jpeg",
                    "size_bytes": 1024,
                }
            ],
            "checklist_items": [
                {"label": "Power off", "checked": True},
                {"label": "Grounding checked", "checked": True},
            ],
        },
    )
    assert good_submit.status_code == 201

    # Reject without comment -> 400
    bad_reject = await client.post(
        f"/api/v1/tasks/{task_id}/review",
        headers=mgr_headers,
        json={"action": "REJECT", "reviewer_comment": "   "},
    )
    assert bad_reject.status_code == 400

    # Reject with comment -> REWORK
    reject_res = await client.post(
        f"/api/v1/tasks/{task_id}/review",
        headers=mgr_headers,
        json={"action": "REJECT", "reviewer_comment": "Need clearer photo"},
    )
    assert reject_res.status_code == 200
    assert reject_res.json()["status"] == "REJECTED"

    # Re-submit from REWORK -> IN_REVIEW
    resubmit = await client.post(
        f"/api/v1/tasks/{task_id}/submissions",
        headers=worker_headers,
        json={
            "comment": "Updated photo",
            "files": [
                {
                    "file_key": file_key,
                    "file_type": "PHOTO",
                    "mime_type": "image/jpeg",
                    "size_bytes": 1024,
                }
            ],
            "checklist_items": [
                {"label": "Power off", "checked": True},
                {"label": "Grounding checked", "checked": True},
            ],
        },
    )
    assert resubmit.status_code == 201

    # Approve -> DONE
    approve_res = await client.post(
        f"/api/v1/tasks/{task_id}/review",
        headers=mgr_headers,
        json={"action": "APPROVE"},
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["status"] == "APPROVED"

    # Verify audit logs and CSV export
    detail = await client.get(f"/api/v1/tasks/{task_id}", headers=mgr_headers)
    assert detail.status_code == 200
    assert detail.json()["task"]["status"] == "DONE"
    actions = {log["action"] for log in detail.json()["audit_logs"]}
    assert {
        "TASK_CREATED",
        "TASK_ASSIGNED",
        "TASK_STATUS_CHANGED",
        "PROOF_SUBMITTED",
        "PROOF_REJECTED",
        "PROOF_APPROVED",
    }.issubset(actions)

    csv_res = await client.get("/api/v1/reports/export", headers=mgr_headers)
    assert csv_res.status_code == 200
    assert "Install panel" in csv_res.text
