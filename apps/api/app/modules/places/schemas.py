"""Pydantic schemas for place discovery and group saved places.

Responses separate Covo-owned data (internal place id, Covo category, save
metadata) from provider-sourced data (nested under ``provider_data``).
"""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.modules.places.models import DiscoveryCategory


class AttributionRead(BaseModel):
    provider: str
    text: str
    url: str | None
    is_fixture: bool


class ProviderDetailsRead(BaseModel):
    """Externally sourced fields. May be absent if provider data was removed."""

    provider: str
    provider_place_id: str
    name: str
    address: str | None
    area: str | None
    city: str | None
    latitude: float | None
    longitude: float | None
    rating: float | None
    rating_count: int | None
    photo_refs: list[str]
    attribution: AttributionRead
    fetched_at: datetime | None = None
    stored: bool = False


class PlaceSummary(BaseModel):
    """A transient search result. May include a Covo place id if already known."""

    place_id: uuid.UUID | None
    provider: str
    provider_place_id: str
    name: str
    category: DiscoveryCategory
    address: str | None
    area: str | None
    city: str | None
    latitude: float | None
    longitude: float | None
    rating: float | None
    rating_count: int | None
    weekly_growth: int | None = None
    photo_ref: str | None
    is_fixture: bool
    attribution: AttributionRead


class NearbyRequest(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    mood: Literal["all", "eat", "ride", "explore"] = "all"
    radius_m: int = Field(default=5000, ge=500, le=50000)


class SearchResponse(BaseModel):
    google_enabled: bool = False
    autocomplete_enabled: bool = False
    results: list[PlaceSummary]
    count: int
    provider: str
    is_fixture: bool
    attribution: AttributionRead
    query: str | None
    category: DiscoveryCategory | None
    location: str


class PlaceView(BaseModel):
    """Canonical Covo place view with optional provider snapshot."""

    place_id: uuid.UUID | None
    category: DiscoveryCategory
    persisted: bool
    created_at: datetime | None
    updated_at: datetime | None
    provider_data: ProviderDetailsRead | None


class SavedPlaceRead(PlaceView):
    group_id: uuid.UUID
    saved_at: datetime
    saved_by_user_id: uuid.UUID | None


class SavePlaceRequest(BaseModel):
    place_id: uuid.UUID | None = None
    provider: str | None = Field(default=None, max_length=32)
    provider_place_id: str | None = Field(default=None, max_length=255)

    @field_validator("provider", "provider_place_id")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @model_validator(mode="after")
    def _need_identity(self) -> "SavePlaceRequest":
        has_internal = self.place_id is not None
        has_external = bool(self.provider and self.provider_place_id)
        if not has_internal and not has_external:
            raise ValueError("Provide place_id or both provider and provider_place_id.")
        if self.provider and not self.provider_place_id:
            raise ValueError("provider_place_id is required with provider.")
        if self.provider_place_id and not self.provider:
            raise ValueError("provider is required with provider_place_id.")
        return self


class PhotoMetadata(BaseModel):
    """Unused placeholder kept out of responses; photo bytes are streamed."""

    photo_ref: str
    provider: str
    metadata: dict[str, Any] | None = None
