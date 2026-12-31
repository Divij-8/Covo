"""Geoapify Places, geocoding and detail lookups. Coordinates use longitude first."""

from __future__ import annotations

from dataclasses import replace

import httpx

from app.modules.places.models import DiscoveryCategory as Cat
from app.modules.places.providers.base import (
    PlacesProvider,
    PlacesProviderError,
    ProviderPhoto,
    ProviderPlace,
)
from app.modules.places.providers.taxonomy import map_provider_category

_CATEGORIES = {
    Cat.CAFES: "catering.cafe",
    Cat.FOOD: "catering.restaurant,catering.fast_food",
    Cat.ACTIVITIES: "entertainment,leisure.park",
    Cat.VIEWPOINTS: "tourism.attraction.viewpoint,natural.water",
    Cat.RIDE_DESTINATIONS: "natural.mountain,tourism.sights.fort,leisure.park.nature_reserve",
    Cat.HIDDEN_GEMS: "tourism.attraction,tourism.sights",
}
_KEYWORDS = {
    "cafe": Cat.CAFES,
    "cafes": Cat.CAFES,
    "coffee": Cat.CAFES,
    "restaurant": Cat.FOOD,
    "restaurants": Cat.FOOD,
    "food": Cat.FOOD,
    "activities": Cat.ACTIVITIES,
    "viewpoints": Cat.VIEWPOINTS,
    "hidden gems": Cat.HIDDEN_GEMS,
    "rides": Cat.RIDE_DESTINATIONS,
}


def _text(value, limit):
    return value.strip()[:limit] if isinstance(value, str) and value.strip() else None


def _coordinate(value, bound):
    if type(value) in (float, int) and abs(value) <= bound:
        return float(value)
    return None


def _place(feature, category=None):
    if not isinstance(feature, dict):
        return None
    props = feature.get("properties")
    if not isinstance(props, dict):
        return None
    pid = props.get("place_id")
    if not isinstance(pid, str) or not pid.strip() or len(pid) > 255:
        return None
    address = _text(props.get("formatted"), 512)
    name = _text(props.get("name"), 255) or _text(props.get("address_line1"), 255)
    if not name and not address:
        return None
    name = name or address[:255]
    raw = props.get("categories")
    tags = tuple(x for x in raw if isinstance(x, str)) if isinstance(raw, list) else ()
    if category is None:
        category = next(
            (
                cat
                for cat, codes in _CATEGORIES.items()
                if any(
                    t == code or t.startswith(code + ".") for code in codes.split(",") for t in tags
                )
            ),
            map_provider_category(tags, name),
        )
    lon, lat = props.get("lon"), props.get("lat")
    geometry = feature.get("geometry")
    if isinstance(geometry, dict) and geometry.get("type") == "Point":
        coords = geometry.get("coordinates")
        if isinstance(coords, list) and len(coords) >= 2:
            lon, lat = coords[:2]
    area = next(
        (
            _text(props.get(k), 160)
            for k in ("suburb", "district", "neighbourhood")
            if _text(props.get(k), 160)
        ),
        None,
    )
    return ProviderPlace(
        provider="geoapify",
        provider_place_id=pid,
        name=name,
        address=address,
        area=area,
        city=_text(props.get("city"), 120),
        category=category,
        latitude=_coordinate(lat, 90),
        longitude=_coordinate(lon, 180),
        provider_types=tags,
        metadata={"categories": list(tags)},
    )


class GeoapifyProvider(PlacesProvider):
    name = "geoapify"
    attribution_text = "Geoapify"
    attribution_url = "https://www.geoapify.com/"

    def __init__(
        self,
        *,
        api_key: str,
        timeout_seconds: float = 8,
        default_location: str = "Hyderabad",
        transport: httpx.BaseTransport | None = None,
    ):
        self._key = api_key
        self._timeout = timeout_seconds
        self._transport = transport
        self._default_location = default_location

    def _fetch(self, path, params, category=None) -> list[ProviderPlace]:
        try:
            with httpx.Client(
                base_url="https://api.geoapify.com",
                timeout=self._timeout,
                transport=self._transport,
            ) as client:
                response = client.get(path, params={**params, "apiKey": self._key, "lang": "en"})
            if response.status_code == 429:
                raise PlacesProviderError(
                    "places_provider_unavailable",
                    "Search is busy. Try again later.",
                    status_code=503,
                )
            if response.status_code == 404 and path == "/v2/place-details":
                return []
            response.raise_for_status()
            body = response.json()
            if not isinstance(body, dict) or not isinstance(body.get("features"), list):
                raise TypeError
        except (httpx.HTTPError, ValueError, TypeError):
            # Never propagate HTTP exceptions containing the request URL and API key.
            raise PlacesProviderError(
                "places_provider_error", "Could not load places. Please try again."
            ) from None
        unique = {}
        for feature in body["features"]:
            item = _place(feature, category)
            if item:
                unique.setdefault(item.provider_place_id, item)
        return list(unique.values())

    def _geocode(self, text, latitude, longitude, *, suggest=False, limit=12):
        return self._fetch(
            "/v1/geocode/autocomplete" if suggest else "/v1/geocode/search",
            {
                "text": text,
                "format": "geojson",
                "filter": "countrycode:in",
                "bias": f"proximity:{longitude},{latitude}",
                "limit": limit,
            },
        )

    def autocomplete(self, *, query, latitude, longitude):
        return self._geocode(query, latitude, longitude, suggest=True, limit=4)

    def nearby(self, *, latitude, longitude, radius_m, mood):
        categories = {
            "all": tuple(_CATEGORIES),
            "eat": (Cat.CAFES, Cat.FOOD),
            "ride": (Cat.RIDE_DESTINATIONS, Cat.VIEWPOINTS),
            "explore": (Cat.ACTIVITIES, Cat.HIDDEN_GEMS, Cat.VIEWPOINTS),
        }[mood]
        return self._fetch("/v2/places", {
            "categories": ",".join(_CATEGORIES[c] for c in categories),
            "limit": 48,
            "filter": f"circle:{longitude},{latitude},{radius_m}",
            "bias": f"proximity:{longitude},{latitude}",
        })

    def search(self, *, query, category, location, latitude, longitude, radius_m):
        query = query.strip()
        keyword = _KEYWORDS.get(query.casefold().replace("é", "e"))
        if keyword and category in (None, keyword):
            category, query = keyword, ""
        if category is None:
            text = query if location.casefold() in query.casefold() else f"{query}, {location}"
            return self._geocode(text, latitude, longitude)
        if location and location.casefold() != self._default_location.casefold():
            centers = self._geocode(location, latitude, longitude, limit=1)
            if not centers or centers[0].longitude is None or centers[0].latitude is None:
                return []
            latitude, longitude = centers[0].latitude, centers[0].longitude
        params = {
            "categories": _CATEGORIES[category],
            "limit": 20,
            "filter": f"circle:{longitude},{latitude},{radius_m}",
            "bias": f"proximity:{longitude},{latitude}",
        }
        if query:
            params["name"] = query
        return self._fetch("/v2/places", params, category)

    def details(self, provider_place_id: str) -> ProviderPlace:
        rows = self._fetch("/v2/place-details", {"id": provider_place_id, "features": "details"})
        if not rows:
            raise PlacesProviderError("place_not_found", "Place not found.", status_code=404)
        # Keep the requested identity stable across lookup, save, and repeat saves.
        return replace(rows[0], provider_place_id=provider_place_id)

    def photo(self, photo_ref: str) -> ProviderPhoto:
        raise PlacesProviderError("place_photo_unavailable", "No provider photo.", status_code=404)
