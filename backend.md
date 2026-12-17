# Правила и архитектура Backend (`backend.md`)

Этот файл задаёт обязательные стандарты для серверной части **ProofOS** (**Python + FastAPI + PostgreSQL**).

---

## 1. Стек и структура `backend/`
- **Фреймворк:** FastAPI (Python 3.12+)
- **БД и миграции:** PostgreSQL + SQLAlchemy 2.0 (async) + `asyncpg` + Alembic
- **Валидация:** Pydantic v2 (`schemas/`)
- **S3-клиент:** `boto3` (совместимость с MinIO локально и R2/S3 в продакшне)
- **Структура:**
  - `app/main.py` — точка входа, CORS, роутеры, `/health`
  - `app/core/` — конфиг (`pydantic-settings`), безопасность (JWT, хеширование паролей `passlib`/`bcrypt`), зависимости (`Depends`)
  - `app/models/` — SQLAlchemy-модели
  - `app/schemas/` — Pydantic-схемы запросов и ответов
  - `app/api/v1/` — роутеры по доменам (`auth`, `projects`, `tasks`, `uploads`, `reports`)
  - `app/services/` — бизнес-логика (переходы статусов, S3 presign, audit log)

---

## 2. Базовые принципы безопасности
- **Строгая изоляция компаний (Multi-tenancy):** Любой запрос к БД обязан фильтроваться по `company_id` текущего пользователя из JWT (`Depends(get_current_user)`). Запрещено доверять `company_id`, переданному в теле запроса.
- **Проверка прав (RBAC):**
  - `ADMIN` / `MANAGER`: создание проектов, задач, требований, приглашение сотрудников, приёмка/возврат работ, просмотр отчётов компании.
  - `WORKER`: просмотр только назначенных ему проектов/задач, смена статуса в работу, загрузка доказательств, отправка на проверку.
  - Реализовывать через FastAPI-зависимости, например `Depends(require_roles("ADMIN", "MANAGER"))`.

---

## 3. Основные сущности БД (SQLAlchemy / PostgreSQL)
- `companies`: `id`, `name`, `created_at`
- `users`: `id`, `company_id`, `email`, `phone`, `name`, `role` (`ADMIN | MANAGER | WORKER`), `password_hash`, `is_active`, `created_at`
- `invites`: `id`, `company_id`, `token`, `role`, `expires_at`, `used_at`
- `projects`: `id`, `company_id`, `title`, `address`, `status` (`ACTIVE | ARCHIVED`), `created_at`
- `tasks`: `id`, `project_id`, `company_id`, `assignee_id`, `creator_id`, `title`, `description`, `status`, `deadline`, `created_at`
- `task_requirements`: `id`, `task_id`, `min_photos` (int), `require_document` (bool), `checklist_template` (JSONB)
- `proof_submissions`: `id`, `task_id`, `submitted_by_id`, `comment`, `status` (`PENDING | APPROVED | REJECTED`), `reviewer_id`, `reviewer_comment`, `created_at`, `reviewed_at`
- `proof_files`: `id`, `submission_id`, `file_key`, `file_url`, `file_type` (`PHOTO | DOCUMENT`), `mime_type`, `size_bytes`
- `checklist_results`: `id`, `submission_id`, `items` (JSONB: `[{ "label": str, "checked": bool, "note": str | None }]`)
- `audit_logs`: `id`, `company_id`, `entity_type`, `entity_id`, `user_id`, `action`, `payload` (JSONB), `created_at`

---

## 4. Матрица переходов статусов задачи
Переходы проверяются в сервисном слое. Запрещённые переходы возвращают `400 Bad Request`.

- `TODO` → `IN_PROGRESS` (Исполнитель / Менеджер)
- `IN_PROGRESS` → `IN_REVIEW` (Исполнитель — **только если** выполнены `task_requirements`)
- `REWORK` → `IN_REVIEW` (Исполнитель — при повторной отправке доказательств)
- `IN_REVIEW` → `DONE` (Менеджер — кнопка «Принять»)
- `IN_REVIEW` → `REWORK` (Менеджер — кнопка «На доработку», **обязателен** `reviewer_comment`)

---

## 5. Работа с файлами (S3 / MinIO / Cloudflare R2)
- Файлы **не проходят** через FastAPI при загрузке.
- Эндпоинт `POST /api/v1/uploads/presign`:
  1. Проверяет авторизацию и принадлежность `task_id` компании пользователя.
  2. Проверяет допустимый `mime_type` (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`) и размер файла (до 10 МБ для фото, до 25 МБ для PDF).
  3. Генерирует уникальный `file_key` вида `companies/{company_id}/tasks/{task_id}/{uuid}.{ext}`.
  4. Возвращает `upload_url` (Presigned PUT URL через `boto3`) и `file_key`.
- При создании `ProofSubmission` бэкенд проверяет, что переданные `file_key` начинаются с префикса этой задачи и компании.

---

## 6. Логирование изменений (`audit_logs`)
Каждое значимое действие создаёт запись в `audit_logs` в рамках **той же транзакции SQLAlchemy**:
- `TASK_CREATED`, `TASK_ASSIGNED`, `TASK_STATUS_CHANGED`
- `PROOF_SUBMITTED`, `PROOF_APPROVED`, `PROOF_REJECTED`

---

## 7. Единый формат ошибок и Docker/Coolify
- Формат ответа об ошибке:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Необходимо прикрепить минимум 2 фотографии",
    "details": {}
  }
}
```
- **Healthcheck для Coolify:** `GET /health` возвращает `200 OK` (с проверкой коннекта к PostgreSQL).
- **Dockerfile:** многоступенчатая сборка или лёгкий образ `python:3.12-slim`, запуск через `uvicorn app.main:app --host 0.0.0.0 --port 8000` (миграции `alembic upgrade head` запускаются перед стартом или через entrypoint).
