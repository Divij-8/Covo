"""Model registry: import every model so metadata and Alembic see them all."""

from app.db.base import Base
from app.modules.collections.models import Collection, CollectionPlace
from app.modules.groups.models import (
    Group,
    GroupInvitation,
    GroupMember,
    GroupPreference,
)
from app.modules.outings.models import Outing, Photograph, PlaceMark
from app.modules.places.models import (
    DiscoveryCategory,
    GroupSavedPlace,
    Place,
    PlaceProviderData,
)
from app.modules.users.models import User, LoginNotice

__all__ = [
    "Base",
    "Outing",
    "Photograph",
    "PlaceMark",
    "Collection",
    "CollectionPlace",
    "DiscoveryCategory",
    "Group",
    "GroupInvitation",
    "GroupMember",
    "GroupPreference",
    "GroupSavedPlace",
    "Place",
    "PlaceProviderData",
    "User",
    "LoginNotice",
]
