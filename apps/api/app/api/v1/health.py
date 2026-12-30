"""Liveness and readiness endpoints."""

import logging
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import __version__
from app.core.config import Settings, get_settings
from app.core.database import get_engine

logger = logging.getLogger("covo.health")

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str
    version: str
    environment: str


class ReadinessResponse(BaseModel):
    status: Literal["ok", "unavailable"]
    checks: dict[str, Literal["ok", "unavailable"]]


@router.get("/health", response_model=HealthResponse)
def health(settings: Annotated[Settings, Depends(get_settings)]) -> HealthResponse:
    """Liveness check. Does not touch external services."""
    return HealthResponse(
        service=settings.app_name,
        version=__version__,
        environment=settings.app_env,
    )


@router.get(
    "/health/ready",
    response_model=ReadinessResponse,
    responses={503: {"model": ReadinessResponse}},
)
def readiness() -> JSONResponse:
    """Readiness check. Verifies the database connection."""
    try:
        with get_engine().connect() as connection:
            if get_settings().is_production:
                connection.execute(text("SELECT id FROM users LIMIT 0"))
            else:
                connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        logger.warning("Readiness check failed: database unavailable", exc_info=True)
        payload = ReadinessResponse(status="unavailable", checks={"database": "unavailable"})
        return JSONResponse(status_code=503, content=payload.model_dump())

    payload = ReadinessResponse(status="ok", checks={"database": "ok"})
    return JSONResponse(status_code=200, content=payload.model_dump())
