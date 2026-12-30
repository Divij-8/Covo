"""Authenticated user profile endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, BackgroundTasks
from app.api.deps import get_auth_identity
from app.modules.auth.identity import AuthIdentity
from app.modules.auth.notifications import queue_notice
from app.core.config import Settings, get_settings
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.modules.users.models import User
from app.modules.users.schemas import UserRead, UserUpdate
from app.modules.users.service import update_display_name

router = APIRouter(prefix="/me", tags=["users"])


@router.get("", response_model=UserRead)
def read_me(
    user: Annotated[User, Depends(get_current_user)],
    identity: Annotated[AuthIdentity, Depends(get_auth_identity)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    tasks: BackgroundTasks,
) -> User:
    """Return the authenticated user's local profile."""
    queue_notice(identity, settings, db, tasks)
    return user


@router.patch("", response_model=UserRead)
def update_me(
    payload: UserUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """Update the authenticated user's display name."""
    return update_display_name(db, user, payload.display_name)
