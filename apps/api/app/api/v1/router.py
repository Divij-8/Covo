"""API v1 router. Feature routers are added here as modules are built."""

from fastapi import APIRouter

from app.api.v1.health import router as health_router
from app.modules.collections.router import router as collections_router
from app.modules.groups.router import groups_router, invitations_router
from app.modules.outings.router import router as outings_router
from app.modules.places.router import group_places_router, places_router
from app.modules.users.router import router as users_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(users_router)
api_router.include_router(groups_router)
api_router.include_router(invitations_router)
api_router.include_router(collections_router)
api_router.include_router(places_router)
api_router.include_router(group_places_router)
api_router.include_router(outings_router)
