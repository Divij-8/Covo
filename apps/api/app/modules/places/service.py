"""Places business rules.

All group operations enforce membership on the server. Search results are
transient. Provider data is stored only as a replaceable snapshot when a place
is saved, and Covo-owned rows never depend on provider columns.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.core.errors import AppError
from app.modules.groups.models import GroupMember
from app.modules.groups.service import require_membership
from app.modules.places.models import (
    DiscoveryCategory,
    GroupSavedPlace,
    Place,
    PlaceProviderData,
)
from app.modules.places.providers import (
    GeoapifyProvider,
    Guide,
    OlaMapsProvider,
    provider_error_to_app_error,
)
from app.modules.places.providers.base import (
    PlacesProvider,
    PlacesProviderError,
    ProviderPhoto,
    ProviderPlace,
)
from app.modules.places.providers.wikipedia import Wikipedia
from app.modules.places.schemas import (
    AttributionRead,
    NearbyRequest,
    PlaceSummary,
    PlaceView,
    ProviderDetailsRead,
    SavedPlaceRead,
    SavePlaceRequest,
    SearchResponse,
)
from app.modules.users.models import User


def _attribution(provider: PlacesProvider | type[PlacesProvider]) -> AttributionRead:
    return AttributionRead(
        provider=provider.name,
        text=provider.attribution_text,
        url=provider.attribution_url,
        is_fixture=provider.is_fixture,
    )


def _provider_snapshot(
    provider: PlacesProvider, data: PlaceProviderData
) -> ProviderDetailsRead:
    # A saved snapshot retains its own attribution when the active provider changes.
    source = {
        "wikipedia": Wikipedia,
        "guide": Guide,
        "geoapify": GeoapifyProvider,
        "ola_maps": OlaMapsProvider,
    }.get(data.provider)
    return ProviderDetailsRead(
        provider=data.provider,
        provider_place_id=data.provider_place_id,
        name=data.name,
        address=data.address,
        area=data.area,
        city=data.city,
        latitude=data.latitude,
        longitude=data.longitude,
        rating=data.rating,
        rating_count=data.rating_count,
        photo_refs=list(data.photo_refs or []),
        attribution=_attribution(source or provider),
        fetched_at=data.fetched_at,
        stored=True,
    )


def _provider_place_snapshot(
    provider: PlacesProvider, place: ProviderPlace, *, stored: bool
) -> ProviderDetailsRead:
    return ProviderDetailsRead(
        provider=place.provider,
        provider_place_id=place.provider_place_id,
        name=place.name,
        address=place.address,
        area=place.area,
        city=place.city,
        latitude=place.latitude,
        longitude=place.longitude,
        rating=place.rating,
        rating_count=place.rating_count,
        photo_refs=list(place.photo_refs),
        attribution=_attribution(provider),
        fetched_at=None,
        stored=stored,
    )


def _pick_primary_snapshot(
    place: Place, active_provider: str
) -> PlaceProviderData | None:
    """Prefer the active provider snapshot, else the most recent one."""
    rows = list(place.provider_data or [])
    if not rows:
        return None
    for row in rows:
        if row.provider == active_provider:
            return row
    return max(rows, key=lambda row: row.fetched_at or datetime.min.replace(tzinfo=UTC))


def _to_place_view(
    place: Place, active_provider: PlacesProvider, *, persisted: bool = True
) -> PlaceView:
    snapshot = _pick_primary_snapshot(place, active_provider.name)
    return PlaceView(
        place_id=place.id,
        category=place.category,
        persisted=persisted,
        created_at=place.created_at,
        updated_at=place.updated_at,
        provider_data=(
            _provider_snapshot(active_provider, snapshot) if snapshot is not None else None
        ),
    )


def _to_saved_place_read(
    saved: GroupSavedPlace, place: Place, active_provider: PlacesProvider
) -> SavedPlaceRead:
    snapshot = _pick_primary_snapshot(place, active_provider.name)
    return SavedPlaceRead(
        place_id=place.id,
        category=place.category,
        persisted=True,
        created_at=place.created_at,
        updated_at=place.updated_at,
        provider_data=(
            _provider_snapshot(active_provider, snapshot) if snapshot is not None else None
        ),
        group_id=saved.group_id,
        saved_at=saved.created_at,
        saved_by_user_id=saved.saved_by_user_id,
    )


def _apply_snapshot(data: PlaceProviderData, place: ProviderPlace) -> None:
    data.provider = place.provider
    data.provider_place_id = place.provider_place_id
    data.name = place.name
    data.address = place.address
    data.area = place.area
    data.city = place.city
    data.latitude = place.latitude
    data.longitude = place.longitude
    data.rating = place.rating
    data.rating_count = place.rating_count
    data.photo_refs = list(place.photo_refs)
    data.provider_metadata = dict(place.metadata)
    data.fetched_at = datetime.now(UTC)


def _new_snapshot(place_row: Place, place: ProviderPlace) -> PlaceProviderData:
    now = datetime.now(UTC)
    return PlaceProviderData(
        place_id=place_row.id,
        provider=place.provider,
        provider_place_id=place.provider_place_id,
        name=place.name,
        address=place.address,
        area=place.area,
        city=place.city,
        latitude=place.latitude,
        longitude=place.longitude,
        rating=place.rating,
        rating_count=place.rating_count,
        photo_refs=list(place.photo_refs),
        provider_metadata=dict(place.metadata),
        fetched_at=now,
    )


def _call_provider(function, *args, **kwargs):  # type: ignore[no-untyped-def]
    try:
        return function(*args, **kwargs)
    except PlacesProviderError as exc:
        raise provider_error_to_app_error(exc) from None


# --------------------------------------------------------------------- discovery


def search_places(
    db: Session,
    provider: PlacesProvider,
    *,
    query: str | None,
    category: DiscoveryCategory | None,
    location: str | None,
    latitude: float | None,
    longitude: float | None,
    radius_m: int | None,
    settings: Settings,
    autocomplete: bool = False,
) -> SearchResponse:
    cleaned_query = (query or "").strip()
    cleaned_location = (location or "").strip() or settings.places_default_location
    if not cleaned_query and category is None and provider.name != "guide":
        raise AppError(
            422,
            "validation_error",
            "Enter a search term or choose a category.",
        )
    if len(cleaned_query) > 120:
        raise AppError(422, "validation_error", "Search text must be 120 characters or less.")
    if len(cleaned_location) > 120:
        raise AppError(422, "validation_error", "Location must be 120 characters or less.")

    lat = latitude if latitude is not None else settings.places_default_lat
    lng = longitude if longitude is not None else settings.places_default_lng
    if autocomplete:
        if len(cleaned_query) < 3:
            raise AppError(422, "validation_error", "Type at least three characters.")
        provider_results = _call_provider(
            provider.autocomplete, query=cleaned_query, latitude=lat, longitude=lng
        )
    else:
        provider_results = _call_provider(
            provider.search, query=cleaned_query, category=category, location=cleaned_location,
            latitude=lat, longitude=lng,
            radius_m=radius_m if radius_m is not None else settings.places_default_radius_m,
        )

    if category is not None:
        provider_results = [item for item in provider_results if item.category is category]

    return _search_response(db, provider, provider_results, settings, cleaned_query,
                            category, cleaned_location)


def trending_places(db: Session, settings: Settings) -> SearchResponse:
    provider = Wikipedia()
    return _search_response(db, provider, provider.trending(), settings, "", None, "Hyderabad")


def nearby_places(db: Session, provider: PlacesProvider, request: NearbyRequest,
                  settings: Settings) -> SearchResponse:
    if not isinstance(provider, GeoapifyProvider):
        raise AppError(503, "places_provider_unavailable", "Nearby search is unavailable.")
    places = _call_provider(
        provider.nearby, latitude=round(request.lat, 3), longitude=round(request.lng, 3),
        radius_m=request.radius_m, mood=request.mood,
    )
    return _search_response(db, provider, places, settings, "", None, "Nearby")


def _search_response(
    db: Session, provider: PlacesProvider, provider_results: list[ProviderPlace],
    settings: Settings, cleaned_query: str, category: DiscoveryCategory | None,
    cleaned_location: str,
) -> SearchResponse:
    internal_ids: dict[str, uuid.UUID] = {}
    external_ids = [item.provider_place_id for item in provider_results]
    if external_ids:
        rows = db.execute(
            select(PlaceProviderData.provider_place_id, PlaceProviderData.place_id).where(
                PlaceProviderData.provider == provider.name,
                PlaceProviderData.provider_place_id.in_(external_ids),
            )
        ).all()
        internal_ids = {external: place_id for external, place_id in rows}

    results = [
        PlaceSummary(
            place_id=internal_ids.get(item.provider_place_id),
            provider=item.provider,
            provider_place_id=item.provider_place_id,
            name=item.name,
            category=item.category,
            address=item.address,
            area=item.area,
            city=item.city,
            latitude=item.latitude,
            longitude=item.longitude,
            rating=item.rating,
            rating_count=item.rating_count,
            weekly_growth=item.metadata.get("weekly_growth"),
            photo_ref=item.photo_refs[0] if item.photo_refs else None,
            is_fixture=provider.is_fixture,
            attribution=_attribution(provider),
        )
        for item in provider_results
    ]
    return SearchResponse(
        autocomplete_enabled=settings.live_places_enabled,
        google_enabled=bool(settings.google_places_api_key),
        results=results,
        count=len(results),
        provider=provider.name,
        is_fixture=provider.is_fixture,
        attribution=_attribution(provider),
        query=cleaned_query or None,
        category=category,
        location=cleaned_location,
    )


def lookup_place(
    db: Session,
    provider: PlacesProvider,
    *,
    provider_name: str,
    provider_place_id: str,
) -> PlaceView:
    """Return a live provider detail view, or the stored snapshot if known."""
    if provider_name == "wikipedia":
        provider = Wikipedia()
    if provider_name == "guide":
        provider = Guide()
    if provider_name != provider.name:
        raise AppError(422, "provider_mismatch", "This provider is not active.")
    cleaned_id = provider_place_id.strip()
    if not cleaned_id:
        raise AppError(422, "validation_error", "provider_place_id must not be empty.")

    existing = db.scalar(
        select(PlaceProviderData).where(
            PlaceProviderData.provider == provider.name,
            PlaceProviderData.provider_place_id == cleaned_id,
        )
    )
    if existing is not None:
        place = db.scalar(
            select(Place).options(selectinload(Place.provider_data)).where(
                Place.id == existing.place_id
            )
        )
        if place is not None:
            return _to_place_view(place, provider)

    place_data = _call_provider(provider.details, cleaned_id)
    if place_data.category is None:
        raise AppError(502, "places_provider_error", "The provider returned invalid place data.")
    return PlaceView(
        place_id=None,
        category=place_data.category,
        persisted=False,
        created_at=None,
        updated_at=None,
        provider_data=_provider_place_snapshot(provider, place_data, stored=False),
    )


def get_place(db: Session, place_id: uuid.UUID, provider: PlacesProvider) -> PlaceView:
    place = db.scalar(
        select(Place).options(selectinload(Place.provider_data)).where(Place.id == place_id)
    )
    if place is None:
        raise AppError(404, "place_not_found", "Place not found.")
    return _to_place_view(place, provider)


# ------------------------------------------------------------------ saved places


def _resolve_place_for_save(
    db: Session,
    user: User,
    payload: SavePlaceRequest,
    provider: PlacesProvider,
) -> Place:
    if payload.place_id is not None:
        place = db.scalar(
            select(Place).options(selectinload(Place.provider_data)).where(
                Place.id == payload.place_id
            )
        )
        if place is None:
            raise AppError(404, "place_not_found", "Place not found.")
        return place

    assert payload.provider is not None and payload.provider_place_id is not None
    if payload.provider != provider.name:
        raise AppError(422, "provider_mismatch", "This provider is not active.")

    existing_data = db.scalar(
        select(PlaceProviderData).where(
            PlaceProviderData.provider == provider.name,
            PlaceProviderData.provider_place_id == payload.provider_place_id,
        )
    )
    if existing_data is not None:
        place = db.scalar(
            select(Place).options(selectinload(Place.provider_data)).where(
                Place.id == existing_data.place_id
            )
        )
        if place is not None:
            return place

    place_data = _call_provider(provider.details, payload.provider_place_id)
    place = Place(category=place_data.category, created_by_user_id=user.id)
    db.add(place)
    try:
        db.flush()
        db.add(_new_snapshot(place, place_data))
        db.flush()
    except IntegrityError:
        # Another request saved the same provider place first. Reuse its place.
        db.rollback()
        existing_data = db.scalar(
            select(PlaceProviderData).where(
                PlaceProviderData.provider == provider.name,
                PlaceProviderData.provider_place_id == payload.provider_place_id,
            )
        )
        if existing_data is None:
            raise
        place = db.scalar(
            select(Place).options(selectinload(Place.provider_data)).where(
                Place.id == existing_data.place_id
            )
        )
        if place is None:
            raise AppError(404, "place_not_found", "Place not found.") from None
    return place


def save_place(
    db: Session,
    user: User,
    group_id: uuid.UUID,
    payload: SavePlaceRequest,
    provider: PlacesProvider,
) -> SavedPlaceRead:
    require_membership(db, group_id, user.id)
    if payload.provider == "wikipedia":
        provider = Wikipedia()
    if payload.provider == "guide":
        provider = Guide()
    place = _resolve_place_for_save(db, user, payload, provider)

    existing_save = db.scalar(
        select(GroupSavedPlace).where(
            GroupSavedPlace.group_id == group_id,
            GroupSavedPlace.place_id == place.id,
        )
    )
    if existing_save is not None:
        raise AppError(
            409,
            "place_already_saved",
            "This place is already saved to this group.",
            details={"place_id": str(place.id), "group_id": str(group_id)},
        )

    place_id = place.id
    saved = GroupSavedPlace(
        group_id=group_id, place_id=place_id, saved_by_user_id=user.id
    )
    db.add(saved)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(
            409,
            "place_already_saved",
            "This place is already saved to this group.",
            details={"place_id": str(place_id), "group_id": str(group_id)},
        ) from None
    except Exception:
        db.rollback()
        raise

    saved_row = db.scalar(
        select(GroupSavedPlace).where(
            GroupSavedPlace.group_id == group_id, GroupSavedPlace.place_id == place_id
        )
    )
    place_row = db.scalar(
        select(Place).options(selectinload(Place.provider_data)).where(Place.id == place_id)
    )
    if place_row is None or saved_row is None:
        raise AppError(404, "place_not_found", "Place not found.")
    return _to_saved_place_read(saved_row, place_row, provider)


def list_saved_places(
    db: Session,
    user: User,
    group_id: uuid.UUID,
    *,
    category: DiscoveryCategory | None,
    provider: PlacesProvider,
) -> list[SavedPlaceRead]:
    require_membership(db, group_id, user.id)
    statement = (
        select(GroupSavedPlace, Place)
        .join(Place, Place.id == GroupSavedPlace.place_id)
        .options(selectinload(Place.provider_data))
        .where(GroupSavedPlace.group_id == group_id)
        .order_by(GroupSavedPlace.created_at.desc())
    )
    if category is not None:
        statement = statement.where(Place.category == category)
    rows = db.execute(statement).unique().all()
    return [
        _to_saved_place_read(saved, place, provider)
        for saved, place in rows
    ]


def remove_saved_place(
    db: Session,
    user: User,
    group_id: uuid.UUID,
    place_id: uuid.UUID,
) -> None:
    require_membership(db, group_id, user.id)
    saved = db.scalar(
        select(GroupSavedPlace).where(
            GroupSavedPlace.group_id == group_id,
            GroupSavedPlace.place_id == place_id,
        )
    )
    if saved is None:
        raise AppError(404, "saved_place_not_found", "Saved place not found.")
    db.delete(saved)
    db.commit()


def _require_place_saver_membership(
    db: Session, user: User, place_id: uuid.UUID
) -> Place:
    place = db.scalar(
        select(Place).options(selectinload(Place.provider_data)).where(Place.id == place_id)
    )
    if place is None:
        raise AppError(404, "place_not_found", "Place not found.")
    member = db.scalar(
        select(GroupMember)
        .join(GroupSavedPlace, GroupSavedPlace.group_id == GroupMember.group_id)
        .where(
            GroupSavedPlace.place_id == place_id,
            GroupMember.user_id == user.id,
        )
    )
    if member is None:
        raise AppError(404, "place_not_found", "Place not found.")
    return place


def refresh_place(
    db: Session, user: User, place_id: uuid.UUID, provider: PlacesProvider
) -> PlaceView:
    """Refresh the provider snapshot without touching Covo saves."""
    place = _require_place_saver_membership(db, user, place_id)
    snapshot = db.scalar(
        select(PlaceProviderData).where(
            PlaceProviderData.place_id == place_id,
            PlaceProviderData.provider == provider.name,
        )
    )
    if snapshot is None:
        raise AppError(
            409,
            "provider_data_missing",
            "This place has no provider data to refresh.",
        )
    refreshed = _call_provider(provider.details, snapshot.provider_place_id)
    _apply_snapshot(snapshot, refreshed)
    db.commit()
    db.expire_all()
    place = db.scalar(
        select(Place).options(selectinload(Place.provider_data)).where(Place.id == place_id)
    )
    if place is None:
        raise AppError(404, "place_not_found", "Place not found.")
    return _to_place_view(place, provider)


def remove_provider_data(db: Session, user: User, place_id: uuid.UUID) -> None:
    """Remove all externally sourced data for a place; Covo saves stay intact."""
    _require_place_saver_membership(db, user, place_id)
    rows = db.scalars(
        select(PlaceProviderData).where(PlaceProviderData.place_id == place_id)
    ).all()
    for row in rows:
        db.delete(row)
    db.commit()


def get_photo(
    provider: PlacesProvider,
    *,
    photo_ref: str,
    settings: Settings,
) -> ProviderPhoto:
    cleaned = photo_ref.strip()
    if not cleaned or len(cleaned) > 512:
        raise AppError(422, "validation_error", "A valid photo reference is required.")
    if not provider.is_fixture and not settings.places_photo_proxy_enabled:
        raise AppError(
            404,
            "place_photo_unavailable",
            "Photos from this provider are not enabled.",
        )
    return _call_provider(provider.photo, cleaned)
