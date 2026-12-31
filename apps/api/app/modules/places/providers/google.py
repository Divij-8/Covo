"""Transient Google Maps ratings and photos. Never include in saved snapshots."""

import re
import unicodedata
from math import cos, hypot, radians

import httpx

from ..schemas import ProviderDetailsRead

_BASE = "https://places.googleapis.com/v1/"
_FIELDS = (
    "places.displayName,places.location,places.rating,places.userRatingCount,"
    "places.googleMapsUri,places.attributions"
)


def _words(name: str):
    normalized = unicodedata.normalize("NFKD", name.casefold())
    return set(
        re.findall(r"[^\W_]+", "".join(c for c in normalized if not unicodedata.combining(c)))
    )


def _match(place, candidates):
    # A nearby branch or similarly named business is not sufficient.
    expected = _words(place.name.split(",")[0])
    matches = []
    for item in candidates:
        point = item.get("location", {})
        name = _words(item.get("displayName", {}).get("text", ""))
        if not expected or not name or not point:
            continue
        common = len(expected & name)
        if common / len(expected) < 0.75 or common / len(name) < 0.5:
            continue
        distance = 111_320 * hypot(
            point["latitude"] - place.latitude,
            (point["longitude"] - place.longitude) * cos(radians(place.latitude)),
        )
        if distance <= (1200 if place.provider == "guide" else 300):
            matches.append(item)
    return matches[0] if len(matches) == 1 else None


def _photo(client, item):
    for photo in item.get("photos", [])[:1]:
        name = photo.get("name", "")
        if not re.fullmatch(r"places/[\w-]+/photos/[\w-]+", name):
            continue
        try:
            response = client.get(
                name + "/media", params={"maxWidthPx": 800, "skipHttpRedirect": "true"}
            )
            response.raise_for_status()
            url = response.json()["photoUri"]
            if re.match(r"^https://[\w.-]+\.googleusercontent\.com/", url):
                return {"url": url, "authors": photo.get("authorAttributions", [])}
        except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError):
            pass
    return None


def google_info(place: ProviderDetailsRead, key: str, timeout: float, transport=None):
    if place.latitude is None or place.longitude is None or place.attribution.is_fixture:
        return None
    with_photo = place.provider == "guide" or not place.photo_refs
    query = ", ".join(filter(None, (place.name, place.area, place.city, "India")))
    try:
        with httpx.Client(
            base_url=_BASE, timeout=timeout, transport=transport, headers={"X-Goog-Api-Key": key}
        ) as client:
            response = client.post(
                _BASE + "places:searchText",
                headers={"X-Goog-FieldMask": _FIELDS + (",places.photos" if with_photo else "")},
                json={
                    "textQuery": query,
                    "languageCode": "en",
                    "regionCode": "IN",
                    "pageSize": 5,
                    "locationBias": {
                        "circle": {
                            "center": {"latitude": place.latitude, "longitude": place.longitude},
                            "radius": 1500,
                        }
                    },
                },
            )
            response.raise_for_status()
            item = _match(place, response.json().get("places", []))
            if not item:
                return None
            rating = item.get("rating")
            count = item.get("userRatingCount")
            rated = (
                type(rating) in (int, float)
                and 1 <= rating <= 5
                and type(count) is int
                and count > 0
            )
            return {
                "rating": rating if rated else None,
                "count": count if rated else None,
                "maps": item.get("googleMapsUri"),
                "attributions": item.get("attributions", []),
                "photo": _photo(client, item) if with_photo else None,
            }
    except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
        return None
