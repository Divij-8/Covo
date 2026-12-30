"""Small editorial catalogue. Pins are approximate, images are illustrations."""

from app.modules.places.models import DiscoveryCategory as Cat

from .base import PlacesProvider, PlacesProviderError, ProviderPlace


def pick(key, name, category, area, lat, lng, tags):
    return ProviderPlace(
        provider="guide",
        provider_place_id=key,
        name=name,
        category=category,
        area=area,
        city="Hyderabad" if key != "road" else "Telangana",
        latitude=lat,
        longitude=lng,
        photo_refs=(key,),
        provider_types=tuple(tags.split()),
    )


PICKS = [
    pick(
        "cafe",
        "Roastery Coffee House",
        Cat.CAFES,
        "Banjara Hills",
        17.415,
        78.437,
        "breakfast coffee cafe brunch food",
    ),
    pick(
        "road",
        "Ananthagiri Hills",
        Cat.RIDE_DESTINATIONS,
        "Vikarabad",
        17.313,
        77.864,
        "ride forest trail trekking hills scenic",
    ),
    pick(
        "food",
        "Paradise Biryani",
        Cat.FOOD,
        "Secunderabad",
        17.444,
        78.487,
        "restaurant lunch dinner biryani",
    ),
    pick(
        "city",
        "Charminar",
        Cat.ACTIVITIES,
        "Old City",
        17.3616,
        78.4747,
        "historic market shopping street food walk",
    ),
    pick(
        "lake",
        "Hussain Sagar",
        Cat.VIEWPOINTS,
        "Necklace Road",
        17.423,
        78.473,
        "sunset lake viewpoint walk ride",
    ),
    pick(
        "coffee",
        "Conçu",
        Cat.CAFES,
        "Jubilee Hills",
        17.431,
        78.407,
        "dessert cafe coffee cake bakery food concu",
    ),
    pick(
        "fort",
        "Golconda Fort",
        Cat.HIDDEN_GEMS,
        "Ibrahim Bagh",
        17.3833,
        78.401,
        "fort history sunset activities viewpoint",
    ),
    pick(
        "bowling",
        "The Game Palacio",
        Cat.ACTIVITIES,
        "Inorbit Mall",
        17.434,
        78.386,
        "bowling games indoor arcade madhapur",
    ),
]


class Guide(PlacesProvider):
    name = "guide"
    attribution_text = "Covo guide · approximate pins and illustrative images"

    def search(self, *, query, category, location, latitude, longitude, radius_m):
        results = []
        for p in PICKS:
            text = " ".join(
                [p.name, p.area, p.city, p.category.value, *p.provider_types]
            ).casefold()
            if category and category != p.category:
                continue
            if (
                location.casefold() not in ("hyderabad", "telangana", "")
                and location.casefold() not in text
            ):
                continue
            if all(word.rstrip("s") in text for word in query.casefold().replace("é", "e").split()):
                results.append(p)
        return results

    def details(self, provider_place_id):
        for p in PICKS:
            if p.provider_place_id == provider_place_id:
                return p
        raise PlacesProviderError("place_not_found", "Unknown guide entry.", status_code=404)

    def photo(self, photo_ref):
        raise PlacesProviderError(
            "place_photo_unavailable", "Guide artwork is bundled with Covo.", status_code=404
        )
