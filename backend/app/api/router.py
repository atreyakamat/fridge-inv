from fastapi import APIRouter

from app.api.routes import (
    activity,
    auth,
    boxes,
    dashboard,
    fridges,
    reports,
    samples,
    search,
    settings,
    setup,
    storage,
    users,
)

api_router = APIRouter()


@api_router.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}


api_router.include_router(setup.router)
api_router.include_router(auth.router)
api_router.include_router(dashboard.router)
api_router.include_router(fridges.router)
api_router.include_router(storage.router)
api_router.include_router(boxes.router)
api_router.include_router(samples.router)
api_router.include_router(users.router)
api_router.include_router(search.router)
api_router.include_router(activity.router)
api_router.include_router(reports.router)
api_router.include_router(settings.router)
