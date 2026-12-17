import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_multi_tenant_idor_isolation(client: AsyncClient) -> None:
    # Company A
    reg_a = await client.post(
        "/api/v1/auth/register",
        json={
            "company_name": "Company A",
            "name": "Admin A",
            "email": "a@companya.com",
            "password": "Password123!",
        },
    )
    headers_a = {"Authorization": f"Bearer {reg_a.json()['tokens']['access_token']}"}

    proj_a = await client.post(
        "/api/v1/projects", headers=headers_a, json={"title": "Secret Project A"}
    )
    project_a_id = proj_a.json()["id"]

    task_a = await client.post(
        "/api/v1/tasks",
        headers=headers_a,
        json={"project_id": project_a_id, "title": "Secret Task A"},
    )
    task_a_id = task_a.json()["id"]

    # Company B
    reg_b = await client.post(
        "/api/v1/auth/register",
        json={
            "company_name": "Company B",
            "name": "Admin B",
            "email": "b@companyb.com",
            "password": "Password123!",
        },
    )
    headers_b = {"Authorization": f"Bearer {reg_b.json()['tokens']['access_token']}"}

    # Company B cannot see or access Company A resources
    assert (
        await client.get(f"/api/v1/projects/{project_a_id}", headers=headers_b)
    ).status_code == 404
    assert (
        await client.get(f"/api/v1/tasks/{task_a_id}", headers=headers_b)
    ).status_code == 404
    assert (
        await client.post(
            "/api/v1/uploads/presign",
            headers=headers_b,
            json={
                "task_id": task_a_id,
                "filename": "hack.jpg",
                "mime_type": "image/jpeg",
                "size_bytes": 500,
            },
        )
    ).status_code == 404
    assert (
        await client.post(
            f"/api/v1/tasks/{task_a_id}/review",
            headers=headers_b,
            json={"action": "APPROVE"},
        )
    ).status_code == 404
