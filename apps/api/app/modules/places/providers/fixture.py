"""Opt-in development fixture provider.

Disabled by default. Fixture rows are Covo-owned sample data, clearly labelled
``Sample … (Fixture)`` so they can never be mistaken for real places. The
config layer refuses this provider in production.
"""

from __future__ import annotations

from app.modules.places.models import DiscoveryCategory
from app.modules.places.providers.base import (
    PlacesProvider,
    PlacesProviderError,
    ProviderPhoto,
    ProviderPlace,
)

_FIXTURE_PLACES: tuple[ProviderPlace, ...] = (
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-food-1",
        name="Sample Biryani House (Fixture)",
        category=DiscoveryCategory.FOOD,
        address="Sample address, Banjara Hills, Hyderabad",
        area="Banjara Hills",
        city="Hyderabad",
        latitude=17.4126,
        longitude=78.4392,
        rating=4.4,
        rating_count=128,
        photo_refs=("fixture-photo-food",),
        provider_types=("restaurant", "biryani"),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-food-2",
        name="Sample Chai and Snacks (Fixture)",
        category=DiscoveryCategory.FOOD,
        address="Sample address, Madhapur, Hyderabad",
        area="Madhapur",
        city="Hyderabad",
        latitude=17.4483,
        longitude=78.3915,
        rating=4.1,
        rating_count=64,
        photo_refs=("fixture-photo-food",),
        provider_types=("restaurant", "snacks"),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-cafe-1",
        name="Sample Corner Cafe (Fixture)",
        category=DiscoveryCategory.CAFES,
        address="Sample address, Jubilee Hills, Hyderabad",
        area="Jubilee Hills",
        city="Hyderabad",
        latitude=17.4310,
        longitude=78.4070,
        rating=4.5,
        rating_count=92,
        photo_refs=("fixture-photo-cafe",),
        provider_types=("cafe", "coffee"),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-cafe-2",
        name="Sample Terrace Coffee (Fixture)",
        category=DiscoveryCategory.CAFES,
        address="Sample address, Gachibowli, Hyderabad",
        area="Gachibowli",
        city="Hyderabad",
        latitude=17.4401,
        longitude=78.3489,
        rating=4.2,
        rating_count=47,
        photo_refs=("fixture-photo-cafe",),
        provider_types=("cafe",),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-activity-1",
        name="Sample Bowling Arena (Fixture)",
        category=DiscoveryCategory.ACTIVITIES,
        address="Sample address, Hitec City, Hyderabad",
        area="Hitec City",
        city="Hyderabad",
        latitude=17.4435,
        longitude=78.3772,
        rating=4.3,
        rating_count=210,
        photo_refs=("fixture-photo-activity",),
        provider_types=("bowling", "amusement"),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-activity-2",
        name="Sample City Museum (Fixture)",
        category=DiscoveryCategory.ACTIVITIES,
        address="Sample address, Nampally, Hyderabad",
        area="Nampally",
        city="Hyderabad",
        latitude=17.3854,
        longitude=78.4738,
        rating=4.6,
        rating_count=340,
        photo_refs=("fixture-photo-activity",),
        provider_types=("museum",),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-view-1",
        name="Sample Hilltop Viewpoint (Fixture)",
        category=DiscoveryCategory.VIEWPOINTS,
        address="Sample address, KBR Park edge, Hyderabad",
        area="Banjara Hills",
        city="Hyderabad",
        latitude=17.4156,
        longitude=78.4237,
        rating=4.7,
        rating_count=156,
        photo_refs=("fixture-photo-view",),
        provider_types=("viewpoint", "park"),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-view-2",
        name="Sample Lake Promenade (Fixture)",
        category=DiscoveryCategory.VIEWPOINTS,
        address="Sample address, Hussain Sagar, Hyderabad",
        area="Necklace Road",
        city="Hyderabad",
        latitude=17.4239,
        longitude=78.4738,
        rating=4.2,
        rating_count=88,
        photo_refs=("fixture-photo-view",),
        provider_types=("lake", "viewpoint"),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-gem-1",
        name="Sample Old Street Market (Fixture)",
        category=DiscoveryCategory.HIDDEN_GEMS,
        address="Sample address, Laad Bazaar, Hyderabad",
        area="Charminar",
        city="Hyderabad",
        latitude=17.3616,
        longitude=78.4747,
        rating=4.4,
        rating_count=73,
        photo_refs=("fixture-photo-gem",),
        provider_types=("historic", "market"),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-gem-2",
        name="Sample Stone Archway (Fixture)",
        category=DiscoveryCategory.HIDDEN_GEMS,
        address="Sample address, Golconda, Hyderabad",
        area="Golconda",
        city="Hyderabad",
        latitude=17.3833,
        longitude=78.4011,
        rating=4.5,
        rating_count=51,
        photo_refs=("fixture-photo-gem",),
        provider_types=("historic", "monument"),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-ride-1",
        name="Sample Reservoir Loop (Fixture)",
        category=DiscoveryCategory.RIDE_DESTINATIONS,
        address="Sample route, Shamirpet, Hyderabad",
        area="Shamirpet",
        city="Hyderabad",
        latitude=17.5900,
        longitude=78.5600,
        rating=4.3,
        rating_count=29,
        photo_refs=("fixture-photo-ride",),
        provider_types=("route", "outdoor"),
    ),
    ProviderPlace(
        provider="fixture",
        provider_place_id="fixture-ride-2",
        name="Sample Dam Road Stop (Fixture)",
        category=DiscoveryCategory.RIDE_DESTINATIONS,
        address="Sample route, Osman Sagar, Hyderabad",
        area="Osman Sagar",
        city="Hyderabad",
        latitude=17.3800,
        longitude=78.3200,
        rating=4.1,
        rating_count=18,
        photo_refs=("fixture-photo-ride",),
        provider_types=("route", "dam"),
    ),
)

_PHOTO_LABELS: dict[str, str] = {
    "fixture-photo-food": "Sample food fixture",
    "fixture-photo-cafe": "Sample cafe fixture",
    "fixture-photo-activity": "Sample activity fixture",
    "fixture-photo-view": "Sample viewpoint fixture",
    "fixture-photo-gem": "Sample hidden gem fixture",
    "fixture-photo-ride": "Sample ride fixture",
}


class FixturePlacesProvider(PlacesProvider):
    """Deterministic sample provider for development and tests."""

    name = "fixture"
    attribution_text = "Covo development fixtures"
    attribution_url = None
    is_fixture = True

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
        text = query.strip().lower()
        results: list[ProviderPlace] = []
        for place in _FIXTURE_PLACES:
            if category is not None and place.category is not category:
                continue
            if text:
                haystack = " ".join(
                    filter(
                        None,
                        [place.name, place.area, place.city, place.address, place.category.value],
                    )
                ).lower()
                if text not in haystack:
                    continue
            results.append(place)
        return results

    def details(self, provider_place_id: str) -> ProviderPlace:
        for place in _FIXTURE_PLACES:
            if place.provider_place_id == provider_place_id:
                return place
        raise PlacesProviderError(
            "place_not_found", "Place not found from the provider.", status_code=404
        )

    def photo(self, photo_ref: str) -> ProviderPhoto:
        label = _PHOTO_LABELS.get(photo_ref)
        if label is None:
            raise PlacesProviderError(
                "place_photo_unavailable", "Photo not found.", status_code=404
            )
        svg = (
            "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"640\" height=\"400\" "
            "viewBox=\"0 0 640 400\">"
            "<defs><linearGradient id=\"g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\">"
            "<stop offset=\"0\" stop-color=\"#f3bd9b\"/>"
            "<stop offset=\"1\" stop-color=\"#d4572a\"/>"
            "</linearGradient></defs>"
            "<rect width=\"640\" height=\"400\" fill=\"url(#g)\"/>"
            "<circle cx=\"520\" cy=\"90\" r=\"120\" fill=\"#fff\" opacity=\"0.12\"/>"
            "<text x=\"40\" y=\"350\" font-family=\"sans-serif\" font-size=\"28\" "
            "font-weight=\"700\" fill=\"#fff9f4\">"
            f"{label}</text>"
            "<text x=\"40\" y=\"382\" font-family=\"sans-serif\" font-size=\"16\" "
            "fill=\"#fff9f4\" opacity=\"0.85\">Covo fixture image, not a real photo"
            "</text></svg>"
        )
        return ProviderPhoto(content=svg.encode("utf-8"), media_type="image/svg+xml")
