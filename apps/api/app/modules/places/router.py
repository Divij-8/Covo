"""Place discovery and group saved-place endpoints."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.modules.places import service
from app.modules.places.models import DiscoveryCategory
from app.modules.places.providers import Guide, PlacesProvider, get_places_provider
from app.modules.places.providers.google import google_info
from app.modules.places.schemas import (
    NearbyRequest,
    PlaceView,
    SavedPlaceRead,
    SavePlaceRequest,
    SearchResponse,
)
from app.modules.users.models import User

places_router = APIRouter(prefix="/places", tags=["places"])
group_places_router = APIRouter(prefix="/groups", tags=["places"])


@places_router.get("/google")
def google(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    provider: Annotated[PlacesProvider, Depends(get_places_provider)],
    provider_name: Annotated[str, Query(alias="provider", max_length=32, min_length=1)],
    provider_place_id: Annotated[str, Query(max_length=255, min_length=1)],
):
    if not settings.google_places_api_key or provider_name == "fixture":
        return None
    view = service.lookup_place(
        db, provider, provider_name=provider_name, provider_place_id=provider_place_id
    )
    if not view.provider_data:
        return None
    return google_info(
        view.provider_data, settings.google_places_api_key, settings.places_http_timeout_seconds
    )


@places_router.get("/trending")
def trending(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> SearchResponse:
    return service.trending_places(db, settings)


@places_router.get("/guide")
def guide(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> SearchResponse:
    return service.search_places(
        db,
        Guide(),
        query=" ",
        category=None,
        location="Hyderabad",
        latitude=None,
        longitude=None,
        radius_m=None,
        settings=settings,
    )


@places_router.get("/search", response_model=SearchResponse)
def search_places(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    provider: Annotated[PlacesProvider, Depends(get_places_provider)],
    settings: Annotated[Settings, Depends(get_settings)],
    q: Annotated[str | None, Query(max_length=120)] = None,
    autocomplete: bool = False,
    category: DiscoveryCategory | None = None,
    location: Annotated[str | None, Query(max_length=120)] = None,
    lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
    lng: Annotated[float | None, Query(ge=-180, le=180)] = None,
    radius_m: Annotated[int | None, Query(ge=500, le=50000)] = None,
) -> SearchResponse:
    return service.search_places(
        db,
        provider,
        query=q,
        autocomplete=autocomplete,
        category=category,
        location=location,
        latitude=lat,
        longitude=lng,
        radius_m=radius_m,
        settings=settings,
    )


@places_router.post("/nearby")
def nearby(
    request: NearbyRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    provider: Annotated[PlacesProvider, Depends(get_places_provider)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> SearchResponse:
    return service.nearby_places(db, provider, request, settings)


@places_router.get("/lookup", response_model=PlaceView)
def lookup_place(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    provider: Annotated[PlacesProvider, Depends(get_places_provider)],
    provider_name: Annotated[str, Query(alias="provider", max_length=32, min_length=1)],
    provider_place_id: Annotated[str, Query(max_length=255, min_length=1)],
) -> PlaceView:
    return service.lookup_place(
        db,
        provider,
        provider_name=provider_name,
        provider_place_id=provider_place_id,
    )


@places_router.get("/photo")
def get_photo(
    user: Annotated[User, Depends(get_current_user)],
    provider: Annotated[PlacesProvider, Depends(get_places_provider)],
    settings: Annotated[Settings, Depends(get_settings)],
    provider_name: Annotated[str, Query(alias="provider", max_length=32, min_length=1)],
    photo_ref: Annotated[str, Query(max_length=512, min_length=1)],
) -> Response:
    if provider_name != provider.name:
        from app.core.errors import AppError

        raise AppError(422, "provider_mismatch", "This provider is not active.")
    photo = service.get_photo(provider, photo_ref=photo_ref, settings=settings)
    return Response(
        content=photo.content,
        media_type=photo.media_type,
        headers={
            "Cache-Control": "no-store, private",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )


@places_router.get("/{place_id}", response_model=PlaceView)
def get_place(
    place_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    provider: Annotated[PlacesProvider, Depends(get_places_provider)],
) -> PlaceView:
    return service.get_place(db, place_id, provider)


@places_router.post("/{place_id}/refresh", response_model=PlaceView)
def refresh_place(
    place_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    provider: Annotated[PlacesProvider, Depends(get_places_provider)],
) -> PlaceView:
    return service.refresh_place(db, user, place_id, provider)


@places_router.delete("/{place_id}/provider-data", status_code=status.HTTP_204_NO_CONTENT)
def remove_provider_data(
    place_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    service.remove_provider_data(db, user, place_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@group_places_router.post(
    "/{group_id}/places",
    response_model=SavedPlaceRead,
    status_code=status.HTTP_201_CREATED,
)
def save_place(
    group_id: uuid.UUID,
    payload: SavePlaceRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    provider: Annotated[PlacesProvider, Depends(get_places_provider)],
) -> SavedPlaceRead:
    return service.save_place(db, user, group_id, payload, provider)


@group_places_router.get("/{group_id}/places", response_model=list[SavedPlaceRead])
def list_saved_places(
    group_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    provider: Annotated[PlacesProvider, Depends(get_places_provider)],
    category: DiscoveryCategory | None = None,
) -> list[SavedPlaceRead]:
    return service.list_saved_places(db, user, group_id, category=category, provider=provider)


@group_places_router.delete("/{group_id}/places/{place_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_saved_place(
    group_id: uuid.UUID,
    place_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    service.remove_saved_place(db, user, group_id, place_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
