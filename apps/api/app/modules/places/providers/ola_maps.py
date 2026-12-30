"""Ola Maps Places API adapter.

Everything Ola-specific lives in this file: request paths, query parameter
names, response shapes and category hints. The API key is sent only on
server-side requests and never logged or returned to clients.
"""

from __future__ import annotations

import logging
from uuid import uuid4
from typing import Any

import httpx

from app.modules.places.models import DiscoveryCategory
from app.modules.places.providers.base import (
    PlacesProvider,
    PlacesProviderError,
    ProviderPhoto,
    ProviderPlace,
)
from app.modules.places.providers.taxonomy import map_provider_category

logger = logging.getLogger("covo.places.ola_maps")

_CATEGORY_QUERY: dict[DiscoveryCategory, str] = {
    DiscoveryCategory.FOOD: "restaurants",
    DiscoveryCategory.CAFES: "cafes",
    DiscoveryCategory.ACTIVITIES: "things to do",
    DiscoveryCategory.VIEWPOINTS: "viewpoints",
    DiscoveryCategory.HIDDEN_GEMS: "hidden gems",
    DiscoveryCategory.RIDE_DESTINATIONS: "scenic drives",
}


class OlaMapsProvider(PlacesProvider):
    """Places provider backed by Ola Maps (OSM-derived data)."""

    name = "ola_maps"
    attribution_text = "Ola Maps"
    attribution_url = "https://www.openstreetmap.org/copyright"
    is_fixture = False

    def __init__(
        self,
        *,
        api_key: str,
        base_url: str = "https://api.olamaps.io",
        timeout_seconds: float = 8.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._base_url = base_url.rstrip("/")
        self._timeout = timeout_seconds
        self._transport = transport

    # ------------------------------------------------------------------ public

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
        text = query.strip()
        if not text and category is not None:
            text = _CATEGORY_QUERY[category]
        if not text:
            text = "popular places"
        if location:
            text = f"{text} in {location}"

        payload = self._get(
            "/places/v1/textsearch",
            {
                "input": text,
                "location": f"{latitude},{longitude}",
                "radius": str(radius_m),
            },
        )
        rows = _extract_rows(payload)
        return [self._parse_place(row) for row in rows if _place_id(row)]

    def autocomplete(self, *, query: str, latitude: float, longitude: float) -> list[ProviderPlace]:
        payload = self._get(
            "/places/v1/autocomplete",
            {"input": query, "location": f"{latitude},{longitude}"},
        )
        return [self._parse_place(row) for row in _extract_rows(payload) if _place_id(row)][:4]

    def details(self, provider_place_id: str) -> ProviderPlace:
        payload = self._get(
            "/places/v1/details/advanced",
            {"place_id": provider_place_id},
        )
        row = payload.get("result") or payload.get("data") or payload
        if not isinstance(row, dict) or not _place_id(row):
            raise PlacesProviderError(
                "place_not_found", "Place not found from the provider.", status_code=404
            )
        return self._parse_place(row)

    def photo(self, photo_ref: str) -> ProviderPhoto:
        url = self._url("/places/v1/photo")
        try:
            with self._client() as client:
                response = client.get(
                    url,
                    params={
                        "photo_reference": photo_ref,
                        "max_height": "600",
                        "api_key": self._api_key,
                    },
                )
        except httpx.HTTPError:
            logger.warning("Ola Maps photo request failed")
            raise PlacesProviderError(
                "places_provider_unavailable",
                "The places provider could not be reached.",
                status_code=503,
            ) from None
        if response.status_code == 404:
            raise PlacesProviderError(
                "place_photo_unavailable", "Photo not found.", status_code=404
            )
        if response.status_code >= 400:
            logger.warning("Ola Maps photo error status=%s", response.status_code)
            raise PlacesProviderError(
                "places_provider_error",
                "The places provider could not return the photo.",
                status_code=502,
            )
        media_type = response.headers.get("content-type", "image/jpeg").split(";")[0]
        if not media_type.startswith("image/"):
            raise PlacesProviderError(
                "places_provider_error",
                "The places provider returned an unexpected photo format.",
                status_code=502,
            )
        return ProviderPhoto(content=response.content, media_type=media_type)

    # ----------------------------------------------------------------- helpers

    def _client(self) -> httpx.Client:
        return httpx.Client(
            base_url=self._base_url,
            headers={"X-Request-Id": str(uuid4())},
            timeout=self._timeout,
            transport=self._transport,
        )

    def _url(self, path: str) -> str:
        return path

    def _get(self, path: str, params: dict[str, str]) -> dict[str, Any]:
        query = {**params, "api_key": self._api_key}
        try:
            with self._client() as client:
                response = client.get(path, params=query)
        except httpx.HTTPError:
            logger.warning("Ola Maps request failed path=%s", path)
            raise PlacesProviderError(
                "places_provider_unavailable",
                "The places provider could not be reached. Try again.",
                status_code=503,
            ) from None

        if response.status_code == 404:
            raise PlacesProviderError(
                "place_not_found", "Place not found from the provider.", status_code=404
            )
        if response.status_code >= 400:
            # Never include the request URL or key in logs or errors.
            logger.warning(
                "Ola Maps error path=%s status=%s", path, response.status_code
            )
            raise PlacesProviderError(
                "places_provider_error",
                "The places provider could not complete the request.",
                status_code=502,
            )
        try:
            payload = response.json()
        except ValueError:
            raise PlacesProviderError(
                "places_provider_error",
                "The places provider returned an unexpected response.",
                status_code=502,
            ) from None
        if not isinstance(payload, dict):
            raise PlacesProviderError(
                "places_provider_error",
                "The places provider returned an unexpected response.",
                status_code=502,
            )
        status = str(payload.get("status", "ok")).lower()
        if status == "zero_results":
            return {}
        if status != "ok":
            raise PlacesProviderError(
                "places_provider_error", "The places provider rejected the request."
            )
        return payload

    def _parse_place(self, row: dict[str, Any]) -> ProviderPlace:
        place_id = _place_id(row) or ""
        labels = row.get("structured_formatting")
        if not isinstance(labels, dict):
            labels = {}
        address = _optional_str(
            row.get("formatted_address") or row.get("address") or row.get("short_address")
            or row.get("description")
        )
        name = str(row.get("name") or labels.get("main_text") or address or "Unnamed place")
        types = _types(row)
        area = _optional_str(
            row.get("locality")
            or row.get("locality_name")
            or row.get("area")
            or labels.get("secondary_text")
            or _address_component(row, ("sublocality", "locality", "neighborhood"))
        )
        city = _optional_str(
            row.get("city") or _address_component(row, ("locality", "administrative_area_level_2"))
        )
        latitude, longitude = _coordinates(row)
        rating = _optional_float(row.get("rating"))
        if rating is not None and not (0 <= rating <= 5):
            rating = None
        rating_count = _optional_int(
            row.get("user_ratings_total") or row.get("rating_count") or row.get("total_reviews")
        )
        photos = _photo_refs(row)
        category = map_provider_category(types, name)
        return ProviderPlace(
            provider=self.name,
            provider_place_id=place_id,
            name=name,
            category=category,
            address=address,
            area=area,
            city=city,
            latitude=latitude,
            longitude=longitude,
            rating=rating,
            rating_count=rating_count if rating_count is not None and rating_count >= 0 else None,
            photo_refs=tuple(photos),
            provider_types=tuple(types),
            metadata={"types": types, "raw_status": str(row.get("status") or "")},
        )


def _place_id(row: dict[str, Any]) -> str | None:
    value = row.get("place_id") or row.get("id") or row.get("placeId")
    return _optional_str(value)


def _extract_rows(payload: dict[str, Any]) -> list[dict[str, Any]]:
    candidates: list[Any] = [
        payload.get("results"),
        payload.get("predictions"),
        payload.get("places"),
        payload.get("data"),
    ]
    nested = payload.get("result")
    if isinstance(nested, dict):
        candidates.extend(
            [nested.get("results"), nested.get("places"), nested.get("data")]
        )
    for candidate in candidates:
        if isinstance(candidate, list):
            return [row for row in candidate if isinstance(row, dict)]
    return []


def _types(row: dict[str, Any]) -> list[str]:
    raw = row.get("types") or row.get("categories") or row.get("type") or []
    if isinstance(raw, str):
        return [raw]
    if isinstance(raw, list):
        values: list[str] = []
        for item in raw:
            if isinstance(item, str):
                values.append(item)
            elif isinstance(item, dict):
                label = item.get("name") or item.get("type") or item.get("id")
                if isinstance(label, str):
                    values.append(label)
        return values
    return []


def _photo_refs(row: dict[str, Any]) -> list[str]:
    raw = row.get("photos") or row.get("photo_references") or []
    refs: list[str] = []
    if not isinstance(raw, list):
        return refs
    for item in raw:
        if isinstance(item, str):
            refs.append(item)
        elif isinstance(item, dict):
            ref = item.get("photo_reference") or item.get("photoReference") or item.get("reference")
            if isinstance(ref, str) and ref:
                refs.append(ref)
    return refs[:6]


def _coordinates(row: dict[str, Any]) -> tuple[float | None, float | None]:
    geometry = row.get("geometry")
    if isinstance(geometry, dict):
        location = geometry.get("location")
        if isinstance(location, dict):
            return (
                _optional_float(location.get("lat") or location.get("latitude")),
                _optional_float(location.get("lng") or location.get("lon") or location.get("longitude")),
            )
    location = row.get("location")
    if isinstance(location, dict):
        return (
            _optional_float(location.get("lat") or location.get("latitude")),
            _optional_float(location.get("lng") or location.get("lon") or location.get("longitude")),
        )
    return (
        _optional_float(row.get("latitude") or row.get("lat")),
        _optional_float(row.get("longitude") or row.get("lng") or row.get("lon")),
    )


def _address_component(row: dict[str, Any], wanted_types: tuple[str, ...]) -> str | None:
    components = row.get("address_components")
    if not isinstance(components, list):
        return None
    for component in components:
        if not isinstance(component, dict):
            continue
        types = component.get("types")
        if isinstance(types, list) and any(item in wanted_types for item in types):
            long_name = component.get("long_name") or component.get("longName")
            if isinstance(long_name, str):
                return long_name
    return None


def _optional_str(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _optional_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _optional_int(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None
