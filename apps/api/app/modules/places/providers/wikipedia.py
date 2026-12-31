"""Public Hyderabad attractions ranked by week-over-week readership growth."""

from dataclasses import replace
from datetime import date, timedelta
from threading import Lock
from time import monotonic

import httpx

from app.modules.places.models import DiscoveryCategory as Cat

from .base import PlacesProvider, PlacesProviderError, ProviderPlace

_lock = Lock()
_catalog: dict[str, ProviderPlace] = {}
_expires = 0.0


def growth(views: dict) -> int | None:
    # Wikimedia may return null for days that have not finished processing.
    days = sorted(day for day, count in views.items() if type(count) is int)
    if len(days) < 14:
        return None
    end = date.fromisoformat(days[-1])
    if end < date.today() - timedelta(days=4):
        return None
    counts = [views.get((end - timedelta(days=i)).isoformat()) for i in range(14)]
    if any(type(n) is not int or n < 0 for n in counts):
        return None
    recent, previous = sum(counts[:7]), sum(counts[7:])
    if previous < 35 or recent <= previous:
        return None
    return round(100 * (recent - previous) / previous) or None


def _fetch() -> dict[str, ProviderPlace]:
    params = {
        "action": "query",
        "format": "json",
        "formatversion": 2,
        "generator": "categorymembers",
        "gcmtitle": "Category:Tourist attractions in Hyderabad, India",
        "gcmtype": "page",
        "gcmlimit": 50,
        "prop": "coordinates|pageimages|pageviews",
        "pilimit": 50,
        "colimit": 50,
        "pithumbsize": 640,
        "pilicense": "free",
        "pvipdays": 18,
    }
    pages = {}
    with httpx.Client(
        timeout=4, headers={"User-Agent": "Covo/1.0 (https://github.com/Divij-8/Covo)"}
    ) as client:
        continuation = {}
        for _ in range(4):
            response = client.get(
                "https://en.wikipedia.org/w/api.php", params=params | continuation
            )
            response.raise_for_status()
            body = response.json()
            for page in body["query"]["pages"]:
                pages.setdefault(str(page["pageid"]), {}).update(page)
            continuation = body.get("continue", {})
            if "pvipcontinue" not in continuation:
                break
    catalog = {}
    for key, page in pages.items():
        if not page.get("coordinates") or not page.get("thumbnail"):
            continue
        point = page["coordinates"][0]
        lat, lon = point["lat"], point["lon"]
        url = page["thumbnail"]["source"].split("?")[0]
        if not (16.9 <= lat <= 17.9 and 77.7 <= lon <= 79.1):
            continue
        if not url.startswith(
            (
                "https://upload.wikimedia.org/wikipedia/commons/",
                "https://thumb.wikimedia.org/wikipedia/commons/",
            )
        ):
            continue
        catalog[key] = ProviderPlace(
            provider="wikipedia",
            provider_place_id=key,
            name=page["title"][:150],
            city="Hyderabad region",
            category=Cat.ACTIVITIES,
            latitude=lat,
            longitude=lon,
            photo_refs=(url,),
            metadata={"weekly_growth": growth(page.get("pageviews") or {})},
        )
    return catalog


def _places():
    global _expires, _catalog
    with _lock:
        if monotonic() >= _expires:
            try:
                _catalog = _fetch()
                _expires = monotonic() + 6 * 3600
            except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError):
                _expires = monotonic() + 300
                # Keep details available during outages without claiming stale growth.
                _catalog = {k: replace(p, metadata={}) for k, p in _catalog.items()}
        return _catalog


class Wikipedia(PlacesProvider):
    name = "wikipedia"
    attribution_text = "Wikipedia"
    attribution_url = (
        "https://en.wikipedia.org/wiki/Category:Tourist_attractions_in_Hyderabad,_India"
    )

    def trending(self):
        rising = [p for p in _places().values() if p.metadata.get("weekly_growth")]
        return sorted(rising, key=lambda p: p.metadata["weekly_growth"], reverse=True)[:8]

    def search(self, **kwargs):
        return self.trending()

    def details(self, provider_place_id):
        place = _places().get(provider_place_id)
        if not place:
            raise PlacesProviderError("place_not_found", "Attraction unavailable.", status_code=404)
        return place

    def photo(self, photo_ref):
        raise PlacesProviderError("place_photo_unavailable", "Use the Commons thumbnail.")
