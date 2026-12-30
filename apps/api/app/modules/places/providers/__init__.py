"""Places provider factory and FastAPI dependency.

Only this package knows provider names. The service layer talks to the
``PlacesProvider`` interface, so a different provider can be added without
changing models, APIs or group data.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.modules.places.providers.base import (
    PlacesProvider,
    PlacesProviderError,
    ProviderPhoto,
    ProviderPlace,
)
from app.modules.places.providers.fixture import FixturePlacesProvider
from app.modules.places.providers.geoapify import GeoapifyProvider
from app.modules.places.providers.guide import Guide
from app.modules.places.providers.ola_maps import OlaMapsProvider


def provider_error_to_app_error(exc: PlacesProviderError) -> AppError:
    """Convert a provider failure into the shared API error shape."""
    return AppError(exc.status_code, exc.code, exc.message)


def create_places_provider(settings: Settings) -> PlacesProvider:
    """Build the configured provider. Raises on missing configuration."""
    if settings.places_provider == "fixture":
        if not settings.places_fixture_enabled or settings.is_production:
            raise PlacesProviderError(
                "places_fixture_disabled",
                "Fixture places are disabled.",
                status_code=503,
            )
        return FixturePlacesProvider()

    if settings.places_provider == "geoapify" and settings.geoapify_api_key:
        return GeoapifyProvider(
            api_key=settings.geoapify_api_key,
            default_location=settings.places_default_location,
            timeout_seconds=settings.places_http_timeout_seconds,
        )

    if settings.places_provider == "ola_maps":
        if not settings.ola_maps_api_key:
            raise PlacesProviderError(
                "places_provider_not_configured",
                "Places search is not connected yet. Add the server-side provider key.",
                status_code=503,
            )
        return OlaMapsProvider(
            api_key=settings.ola_maps_api_key,
            base_url=settings.ola_maps_base_url,
            timeout_seconds=settings.places_http_timeout_seconds,
        )

    raise PlacesProviderError(
        "places_provider_not_configured",
        "No places provider is configured.",
        status_code=503,
    )


def get_places_provider(
    settings: Annotated[Settings, Depends(get_settings)],
) -> PlacesProvider:
    """FastAPI dependency that resolves the configured provider."""
    if settings.places_provider in ("geoapify", "ola_maps") and not settings.live_places_enabled:
        return Guide()
    try:
        return create_places_provider(settings)
    except PlacesProviderError as exc:
        raise provider_error_to_app_error(exc) from None


__all__ = [
    "GeoapifyProvider",
    "FixturePlacesProvider",
    "OlaMapsProvider",
    "PlacesProvider",
    "PlacesProviderError",
    "ProviderPhoto",
    "ProviderPlace",
    "create_places_provider",
    "get_places_provider",
    "provider_error_to_app_error",
]
