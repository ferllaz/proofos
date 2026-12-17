import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_register_login_invite_and_rbac(client: AsyncClient) -> None:
    # 1. Register company -> ADMIN
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "company_name": "Alpha Build",
            "name": "Alice Admin",
            "email": "alice@alpha.com",
            "password": "StrongPassword123",
        },
    )
    assert reg_res.status_code == 201
    admin_session = reg_res.json()
    assert admin_session["user"]["role"] == "ADMIN"
    admin_headers = {
        "Authorization": f"Bearer {admin_session['tokens']['access_token']}"
    }

    # 2. Refresh token works
    refresh_res = await client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": admin_session["tokens"]["refresh_token"]},
    )
    assert refresh_res.status_code == 200
    assert "access_token" in refresh_res.json()

    # 3. Create WORKER invite
    inv_res = await client.post(
        "/api/v1/team/invites",
        headers=admin_headers,
        json={"role": "WORKER", "expires_hours": 24},
    )
    assert inv_res.status_code == 201
    invite_token = inv_res.json()["token"]

    # 4. Inspect public invite info
    info_res = await client.get(f"/api/v1/auth/invites/{invite_token}")
    assert info_res.status_code == 200
    assert info_res.json()["company_name"] == "Alpha Build"

    # 5. Accept invite -> WORKER
    accept_res = await client.post(
        f"/api/v1/auth/invites/{invite_token}/accept",
        json={
            "name": "Bob Worker",
            "email": "bob@alpha.com",
            "password": "WorkerPassword123",
        },
    )
    assert accept_res.status_code == 201
    worker_session = accept_res.json()
    assert worker_session["user"]["role"] == "WORKER"
    worker_headers = {
        "Authorization": f"Bearer {worker_session['tokens']['access_token']}"
    }

    # 6. Re-using invite fails
    reuse_res = await client.post(
        f"/api/v1/auth/invites/{invite_token}/accept",
        json={
            "name": "Eve",
            "email": "eve@alpha.com",
            "password": "WorkerPassword123",
        },
    )
    assert reuse_res.status_code == 400

    # 7. WORKER cannot access manager-only endpoints
    assert (
        await client.get("/api/v1/team/members", headers=worker_headers)
    ).status_code == 403
    assert (
        await client.get("/api/v1/reports/dashboard", headers=worker_headers)
    ).status_code == 403
    assert (
        await client.post(
            "/api/v1/projects",
            headers=worker_headers,
            json={"title": "Unauthorized"},
        )
    ).status_code == 403
