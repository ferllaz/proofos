from fastapi import APIRouter

from app.api.v1 import auth, projects, reports, tasks, team, uploads

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(team.router)
api_router.include_router(projects.router)
api_router.include_router(tasks.router)
api_router.include_router(uploads.router)
api_router.include_router(reports.router)
