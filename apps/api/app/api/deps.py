"""Shared FastAPI dependencies."""

from typing import Annotated

from fastapi import Depends, Header
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.errors import AppError
from app.modules.auth.identity import AuthIdentity
from app.modules.auth.verifier import get_token_verifier
from app.modules.users.models import User
from app.modules.users.service import provision_user
from sqlalchemy.orm import Session

bearer_scheme = HTTPBearer(auto_error=False)


def get_auth_identity(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    x_dev_auth_subject: Annotated[str | None, Header(alias="X-Dev-Auth-Subject")] = None,
    settings: Annotated[Settings, Depends(get_settings)] = None,  # type: ignore[assignment]
) -> AuthIdentity:
    """Resolve the caller identity. Use this dependency on every protected route.

    With `AUTH_DEV_MODE=true` in development or test, the `X-Dev-Auth-Subject`
    header stands in for a Supabase user id. Otherwise a Supabase bearer token
    is required and verified.
    """
    # Dev header auth only applies while Supabase verification is unconfigured.
    # Once Supabase settings exist, every protected route requires a real JWT.
    if settings.auth_dev_mode and not (settings.supabase_url or settings.supabase_jwt_secret):
        subject = (x_dev_auth_subject or "dev-user").strip()
        if not subject:
            raise AppError(
                status_code=401,
                code="invalid_dev_subject",
                message="X-Dev-Auth-Subject must not be empty.",
            )
        return AuthIdentity(subject=subject, method="dev_header")

    if credentials is None or not credentials.credentials:
        raise AppError(
            status_code=401,
            code="not_authenticated",
            message="A bearer access token is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    verifier = get_token_verifier(settings)
    return verifier.verify(credentials.credentials)


def get_current_user(
    identity: Annotated[AuthIdentity, Depends(get_auth_identity)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """Resolve the verified caller to a local user row, provisioning on first use."""
    return provision_user(db, identity)
