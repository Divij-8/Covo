"""Supabase JWT verification.

The API accepts Supabase-issued access tokens. Verification supports two modes:

1. `SUPABASE_URL` is set: signing keys are fetched from the project's JWKS
   endpoint (`<url>/auth/v1/.well-known/jwks.json`). This is the preferred path.
2. `SUPABASE_JWT_SECRET` is set: the legacy HS256 shared secret is used.

If neither is set, verification is not configured and protected routes answer
503. The API never invents its own login flow and never stores passwords.
"""

import logging
from functools import lru_cache

import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientError

from app.core.config import Settings
from app.core.errors import AppError
from app.modules.auth.identity import AuthIdentity

logger = logging.getLogger("covo.auth")

_REQUIRED_CLAIMS = ["exp", "sub", "aud"]
_ASYMMETRIC_ALGORITHMS = ["ES256", "RS256"]


class SupabaseTokenVerifier:
    """Verify Supabase access tokens and return the caller identity."""

    def __init__(self, settings: Settings) -> None:
        self._audience = settings.supabase_jwt_audience
        self._secret = settings.supabase_jwt_secret
        if settings.supabase_url:
            jwks_url = f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
            self._jwk_client: PyJWKClient | None = PyJWKClient(
                jwks_url, cache_keys=True, lifespan=300
            )
        else:
            self._jwk_client = None

    @property
    def is_configured(self) -> bool:
        return self._jwk_client is not None or self._secret is not None

    def verify(self, token: str) -> AuthIdentity:
        if not self.is_configured:
            raise AppError(
                status_code=503,
                code="auth_not_configured",
                message="Authentication verification is not configured on this server.",
            )

        try:
            if self._jwk_client is not None:
                signing_key = self._jwk_client.get_signing_key_from_jwt(token)
                key: object = signing_key.key
                algorithms = _ASYMMETRIC_ALGORITHMS
            else:
                key = self._secret
                algorithms = ["HS256"]

            payload = jwt.decode(
                token,
                key,
                algorithms=algorithms,
                audience=self._audience,
                options={"require": _REQUIRED_CLAIMS},
            )
        except jwt.ExpiredSignatureError as exc:
            raise AppError(
                status_code=401, code="token_expired", message="The access token has expired."
            ) from exc
        except (jwt.InvalidTokenError, PyJWKClientError) as exc:
            logger.info("Rejected access token: %s", exc)
            raise AppError(
                status_code=401, code="invalid_token", message="The access token is not valid."
            ) from exc

        subject = payload.get("sub")
        if not isinstance(subject, str) or not subject:
            raise AppError(
                status_code=401, code="invalid_token", message="The access token has no subject."
            )
        email = payload.get("email")
        amr = payload.get("amr")
        timestamps = (
            [
                m["timestamp"]
                for m in amr
                if isinstance(m, dict)
                and m.get("method") == "password"
                and isinstance(m.get("timestamp"), int)
            ]
            if isinstance(amr, list)
            else []
        )
        return AuthIdentity(
            session_id=payload.get("session_id")
            if isinstance(payload.get("session_id"), str)
            else None,
            password_time=max(timestamps, default=None),
            subject=subject,
            method="supabase_jwt",
            email=email if isinstance(email, str) and email else None,
            display_name=_display_name_from_claims(payload),
        )


def _display_name_from_claims(payload: dict[str, object]) -> str | None:
    """Read an optional display name from Supabase user metadata claims."""
    metadata = payload.get("user_metadata")
    if isinstance(metadata, dict):
        for key in ("full_name", "name", "display_name"):
            value = metadata.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()[:80]
    for key in ("name", "preferred_username"):
        value = payload.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()[:80]
    return None


@lru_cache
def _build_verifier(
    supabase_url: str | None, secret: str | None, audience: str
) -> SupabaseTokenVerifier:
    settings = Settings(
        _env_file=None,
        supabase_url=supabase_url,
        supabase_jwt_secret=secret,
        supabase_jwt_audience=audience,
    )
    return SupabaseTokenVerifier(settings)


def get_token_verifier(settings: Settings) -> SupabaseTokenVerifier:
    """Return a cached verifier for the current auth settings."""
    return _build_verifier(
        settings.supabase_url, settings.supabase_jwt_secret, settings.supabase_jwt_audience
    )


def clear_verifier_cache() -> None:
    """Drop cached verifiers (used by tests after auth settings change)."""
    _build_verifier.cache_clear()
