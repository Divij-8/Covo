"""User provisioning and profile operations."""

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.auth.identity import AuthIdentity
from app.modules.users.models import User


def _initial_display_name(identity: AuthIdentity) -> str:
    if identity.display_name:
        return identity.display_name[:80]
    if identity.email and "@" in identity.email:
        local_part = identity.email.split("@", 1)[0].strip()
        if local_part:
            return local_part[:80]
    return "Covo member"


def provision_user(db: Session, identity: AuthIdentity) -> User:
    """Return the local user for a verified auth subject, creating it once.

    The `users.auth_subject` unique index makes this safe under concurrent first
    requests: the losing request catches the integrity error and reads the row
    that the winner committed.
    """
    existing = db.scalar(select(User).where(User.auth_subject == identity.subject))
    if existing is not None:
        return existing

    user = User(
        auth_subject=identity.subject,
        display_name=_initial_display_name(identity),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(select(User).where(User.auth_subject == identity.subject))
        if existing is not None:
            return existing
        raise
    db.refresh(user)
    return user


def update_display_name(db: Session, user: User, display_name: str) -> User:
    cleaned = display_name.strip()
    if not cleaned:
        raise AppError(422, "validation_error", "Display name must not be empty.")
    user.display_name = cleaned[:80]
    db.commit()
    db.refresh(user)
    return user
