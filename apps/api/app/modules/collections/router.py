"""Collections only reference places already saved by the same group."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, StringConstraints
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.errors import AppError
from app.modules.collections.models import Collection, CollectionPlace
from app.modules.groups.service import require_membership
from app.modules.places.models import GroupSavedPlace
from app.modules.users.models import User

Database = Annotated[Session, Depends(get_db)]


def check_member(group_id: UUID, db: Database, user: Annotated[User, Depends(get_current_user)]) -> None:
    require_membership(db, group_id, user.id)


router = APIRouter(
    prefix="/groups/{group_id}/collections", tags=["collections"],
    dependencies=[Depends(check_member)],
)


class CollectionName(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class CollectionRead(BaseModel):
    id: UUID
    name: str
    place_ids: list[UUID]


def find_collection(group_id: UUID, collection_id: UUID, db: Database) -> Collection:
    row = db.scalar(select(Collection).where(
        Collection.group_id == group_id, Collection.id == collection_id
    ))
    if row is None:
        raise AppError(404, "collection_not_found", "Collection no longer exists. Refresh the list.")
    return row


CurrentCollection = Annotated[Collection, Depends(find_collection)]


@router.get("")
def list_collections(group_id: UUID, db: Database) -> list[CollectionRead]:
    rows = db.scalars(select(Collection).where(
        Collection.group_id == group_id
    ).order_by(Collection.name_key))
    result = {row.id: CollectionRead(id=row.id, name=row.name, place_ids=[]) for row in rows}
    for link in db.scalars(select(CollectionPlace).where(CollectionPlace.group_id == group_id)):
        if link.collection_id in result:
            result[link.collection_id].place_ids.append(link.place_id)
    return list(result.values())


def save_name(db: Session, row: Collection, payload: CollectionName) -> None:
    row.name = " ".join(payload.name.split())
    row.name_key = row.name.casefold()
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "duplicate_collection", "Your group already uses that name.") from None


@router.post("", status_code=201)
def create_collection(group_id: UUID, db: Database, payload: CollectionName) -> CollectionRead:
    row = Collection(group_id=group_id)
    save_name(db, row, payload)
    return CollectionRead(id=row.id, name=row.name, place_ids=[])


@router.patch("/{collection_id}", status_code=204)
def rename_collection(row: CurrentCollection, db: Database, payload: CollectionName) -> Response:
    save_name(db, row, payload)
    return Response(status_code=204)


@router.delete("/{collection_id}", status_code=204)
def delete_collection(row: CurrentCollection, db: Database) -> Response:
    db.delete(row)
    db.commit()
    return Response(status_code=204)


@router.post("/{collection_id}/places/{place_id}", status_code=204)
def add_place(row: CurrentCollection, place_id: UUID, db: Database) -> Response:
    saved = db.scalar(select(GroupSavedPlace).where(
        GroupSavedPlace.group_id == row.group_id, GroupSavedPlace.place_id == place_id
    ).with_for_update())
    if saved is None:
        raise AppError(404, "saved_place_not_found", "Saved place not found.")
    if db.get(CollectionPlace, (row.group_id, row.id, place_id)) is None:
        db.add(CollectionPlace(group_id=row.group_id, collection_id=row.id, place_id=place_id))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise AppError(409, "collection_changed", "Collection changed. Refresh the list.") from None
    return Response(status_code=204)


@router.delete("/{collection_id}/places/{place_id}", status_code=204)
def remove_place(row: CurrentCollection, place_id: UUID, db: Database) -> Response:
    link = db.get(CollectionPlace, (row.group_id, row.id, place_id))
    if link:
        db.delete(link)
        db.commit()
    return Response(status_code=204)
