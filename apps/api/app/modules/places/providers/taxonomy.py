"""Map provider category labels to Covo discovery categories."""

from app.modules.places.models import DiscoveryCategory

# Ordered rules: the first matching keyword wins. Adapters call this so Covo
# categories stay stable if a provider changes its own type names.
_CATEGORY_KEYWORDS: tuple[tuple[DiscoveryCategory, tuple[str, ...]], ...] = (
    (
        DiscoveryCategory.CAFES,
        (
            "cafe",
            "café",
            "coffee",
            "bakery",
            "tea",
            "dessert",
            "ice_cream",
            "juice",
        ),
    ),
    (
        DiscoveryCategory.FOOD,
        (
            "restaurant",
            "food",
            "meal",
            "biryani",
            "dhaba",
            "bar",
            "pub",
            "fast_food",
            "food_court",
            "catering",
        ),
    ),
    (
        DiscoveryCategory.ACTIVITIES,
        (
            "amusement",
            "bowling",
            "museum",
            "cinema",
            "movie",
            "gym",
            "sports",
            "stadium",
            "arcade",
            "zoo",
            "aquarium",
            "gaming",
            "theme_park",
            "water_park",
            "art_gallery",
        ),
    ),
    (
        DiscoveryCategory.HIDDEN_GEMS,
        (
            "historic",
            "monument",
            "temple",
            "mosque",
            "church",
            "place_of_worship",
            "landmark",
            "heritage",
            "tourist_attraction",
            "market",
            "shopping",
        ),
    ),
    (
        DiscoveryCategory.VIEWPOINTS,
        (
            "viewpoint",
            "observation",
            "scenic",
            "hill",
            "lake",
            "park",
            "nature",
            "garden",
        ),
    ),
    (
        DiscoveryCategory.RIDE_DESTINATIONS,
        (
            "route",
            "ride",
            "highway",
            "dam",
            "fort",
            "outdoor",
            "camping",
            "trek",
        ),
    ),
)


def map_provider_category(
    provider_types: tuple[str, ...] | list[str],
    name: str = "",
) -> DiscoveryCategory:
    """Choose the closest Covo category from provider types and the place name."""
    haystack = " ".join(
        [*(str(value).lower() for value in provider_types), name.lower()]
    )
    for category, keywords in _CATEGORY_KEYWORDS:
        if any(keyword in haystack for keyword in keywords):
            return category
    return DiscoveryCategory.HIDDEN_GEMS
