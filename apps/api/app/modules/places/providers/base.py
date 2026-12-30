"""Provider abstraction for places.

Adapters translate one external provider into Covo's normalized shape. No
provider-specific field names or HTTP details leave this package.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field

from app.modules.places.models import DiscoveryCategory


class PlacesProviderError(Exception):
    """A provider failure with a stable code safe to map to an API error."""

    def __init__(
        self,
        code: str,
        message: str,
        *,
        status_code: int = 502,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class ProviderPlace:
    """Normalized place data returned by a provider adapter."""

    provider: str
    provider_place_id: str
    name: str
    category: DiscoveryCategory
    address: str | None = None
    area: str | None = None
    city: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    rating: float | None = None
    rating_count: int | None = None
    photo_refs: tuple[str, ...] = ()
    provider_types: tuple[str, ...] = ()
    metadata: dict[str, object] = field(default_factory=dict)


@dataclass(frozen=True)
class ProviderPhoto:
    content: bytes
    media_type: str


class PlacesProvider(ABC):
    """Interface every place data provider must implement."""

    name: str
    attribution_text: str
    attribution_url: str | None = None
    is_fixture: bool = False

    @abstractmethod
    def search(
        self,
        *,
        query: str,
        category: DiscoveryCategory | None,
        location: str,
        latitude: float,
        longitude: float,
        radius_m: int,
    ) -> list[ProviderPlace]:
        """Search places near a location."""

    def autocomplete(self, *, query: str, latitude: float, longitude: float) -> list[ProviderPlace]:
        """Providers without live suggestions rely on the bundled guide."""
        return []

    @abstractmethod
    def details(self, provider_place_id: str) -> ProviderPlace:
        """Fetch one place by its external provider id."""

    @abstractmethod
    def photo(self, photo_ref: str) -> ProviderPhoto:
        """Fetch photo bytes for an external photo reference."""
