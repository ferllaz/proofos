import uuid
from collections.abc import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.database import Base, get_db
from app.main import app
from app.services import s3_service

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"


@pytest_asyncio.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    engine = create_async_engine(TEST_DATABASE_URL, echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )
    async with session_factory() as session:
        yield session

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest_asyncio.fixture
async def client(
    db_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> AsyncGenerator[AsyncClient, None]:
    async def override_get_db() -> AsyncGenerator[AsyncSession, None]:
        yield db_session

    def fake_presign_put(*, company_id, task_id, mime_type, size_bytes):
        file_type, ext = s3_service.validate_upload_metadata(mime_type, size_bytes)
        file_key = f"companies/{company_id}/tasks/{task_id}/{uuid.uuid4()}.{ext}"
        return f"https://s3.local/upload/{file_key}", file_key, file_type

    def fake_presign_get(file_key: str) -> str:
        return f"https://s3.local/download/{file_key}"

    app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(s3_service, "create_presigned_put", fake_presign_put)
    monkeypatch.setattr(s3_service, "create_presigned_get", fake_presign_get)
    monkeypatch.setattr("app.services.proof_service.create_presigned_get", fake_presign_get)

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://testserver"
    ) as ac:
        yield ac

    app.dependency_overrides.clear()
