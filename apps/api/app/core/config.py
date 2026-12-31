"""Application settings loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Repository root is four parents up in the repo layout. In a container the
# tree is shallower (/app/app/core/config.py), so fall back to the top folder.
_THIS_FILE = Path(__file__).resolve()
_PARENTS = _THIS_FILE.parents
REPO_ROOT = _PARENTS[4] if len(_PARENTS) > 4 else _PARENTS[-1]

Environment = Literal["development", "test", "staging", "production"]


class Settings(BaseSettings):
    """Runtime configuration. Values come from the environment or the root `.env`."""

    model_config = SettingsConfigDict(
        env_file=(REPO_ROOT / ".env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Covo API"
    app_env: Environment = "development"
    api_v1_prefix: str = "/api/v1"
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    log_level: str = "INFO"

    cors_origins: str = "http://localhost:3000"

    database_url: str = "postgresql+psycopg://covo:covo@localhost:5432/covo"
    redis_url: str | None = None

    supabase_url: str | None = None
    supabase_jwt_secret: str | None = None
    supabase_jwt_audience: str = "authenticated"
    auth_dev_mode: bool = False

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_from: str = ""
    smtp_user: str = ""
    smtp_password: str = ""

    invitation_default_expiry_hours: int = 168
    invitation_max_expiry_hours: int = 720

    # Places discovery. Provider keys are server-side only.
    places_provider: Literal["geoapify", "ola_maps", "fixture", "none"] = "geoapify"
    geoapify_api_key: str | None = None
    google_places_api_key: str | None = None
    ola_maps_api_key: str | None = None
    ola_maps_base_url: str = "https://api.olamaps.io"
    places_fixture_enabled: bool = False
    places_default_location: str = "Hyderabad"
    places_default_lat: float = 17.3850
    places_default_lng: float = 78.4867
    places_default_radius_m: int = 10000
    # Ola Maps terms do not clearly permit photo proxying or caching. Keep this
    # false until Ola confirms. Fixture photos are Covo-owned and always allowed.
    places_photo_proxy_enabled: bool = False
    places_http_timeout_seconds: float = 8.0

    @field_validator(
        "supabase_url",
        "supabase_jwt_secret",
        "redis_url",
        "geoapify_api_key",
        "google_places_api_key",
        "ola_maps_api_key",
        mode="before",
    )
    @classmethod
    def _empty_string_to_none(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return value

    @field_validator("supabase_url")
    @classmethod
    def _strip_trailing_slash(cls, value: str | None) -> str | None:
        return value.rstrip("/") if value else value

    @field_validator("ola_maps_base_url")
    @classmethod
    def _strip_ola_base_url(cls, value: str) -> str:
        return value.rstrip("/")

    @model_validator(mode="after")
    def _forbid_dev_auth_outside_development(self) -> "Settings":
        if self.auth_dev_mode and self.app_env not in ("development", "test"):
            raise ValueError("AUTH_DEV_MODE is only allowed when APP_ENV is development or test.")
        return self

    @model_validator(mode="after")
    def _validate_places_settings(self) -> "Settings":
        if self.places_fixture_enabled and self.is_production:
            raise ValueError("PLACES_FIXTURE_ENABLED is not allowed in production.")
        if self.places_provider == "fixture" and not self.places_fixture_enabled:
            raise ValueError("PLACES_PROVIDER=fixture requires PLACES_FIXTURE_ENABLED=true.")
        return self

    @property
    def cors_origin_list(self) -> tuple[str, ...]:
        """CORS origins parsed from the comma-separated `CORS_ORIGINS` value."""
        return tuple(origin.strip() for origin in self.cors_origins.split(",") if origin.strip())

    @property
    def live_places_enabled(self) -> bool:
        return bool(
            (self.places_provider == "geoapify" and self.geoapify_api_key)
            or (self.places_provider == "ola_maps" and self.ola_maps_api_key)
        )

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    """Return the cached settings instance."""
    return Settings()
