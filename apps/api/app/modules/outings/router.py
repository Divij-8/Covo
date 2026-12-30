"""One lifecycle for ideas, confirmed itineraries and memories."""

from base64 import b64decode
from datetime import UTC, datetime
from io import BytesIO
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from PIL import Image, ImageOps
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.errors import AppError
from app.modules.groups.models import GroupMember, MemberRole
from app.modules.groups.service import require_membership
from app.modules.places.models import GroupSavedPlace
from app.modules.users.models import User

from .models import Outing, Photograph, PlaceMark
from .schemas import Contribution, ImageUpload, Mark, Plan

DB = Annotated[Session, Depends(get_db)]


def member(group_id: UUID, db: DB, user: Annotated[User, Depends(get_current_user)]) -> GroupMember:
    return require_membership(db, group_id, user.id)


Member = Annotated[GroupMember, Depends(member)]
router = APIRouter(prefix="/groups/{group_id}", tags=["outings"], dependencies=[Depends(member)])


def find(outing_id: UUID, group_id: UUID, db: DB) -> Outing:
    row = db.scalar(
        select(Outing).where(Outing.id == outing_id, Outing.group_id == group_id).with_for_update()
    )
    if not row:
        raise AppError(404, "outing_not_found", "Outing no longer available.")
    return row


Current = Annotated[Outing, Depends(find)]


def check_author(author: UUID, actor: GroupMember):
    if actor.user_id != author and actor.role == MemberRole.MEMBER:
        raise AppError(403, "forbidden", "Only the creator or a group manager can delete this.")


def validate_places(db: Session, group_id: UUID, ids: set[UUID]):
    if ids and ids != set(
        db.scalars(
            select(GroupSavedPlace.place_id).where(
                GroupSavedPlace.group_id == group_id, GroupSavedPlace.place_id.in_(ids)
            )
        )
    ):
        raise AppError(404, "saved_place_not_found", "Choose a place saved by this group.")


@router.get("/outings")
def board(group_id: UUID, db: DB):
    rows = db.scalars(
        select(Outing).where(Outing.group_id == group_id).order_by(Outing.created_at.desc())
    ).all()
    photos = {}
    for photo in db.scalars(
        select(Photograph)
        .join(Outing)
        .where(Outing.group_id == group_id)
        .order_by(Photograph.created_at)
    ):
        photos.setdefault(photo.outing_id, []).append({"id": photo.id, "author": photo.author})
    return [
        dict(
            **row.details,
            id=row.id,
            author=row.author,
            state=row.state,
            revision=row.revision,
            contributions=row.contributions,
            photos=photos.get(row.id, []),
        )
        for row in rows
    ]


def persist(db: Session, row: Outing, payload: Plan):
    if payload.state == "completed" and payload.start and payload.start > datetime.now(UTC):
        raise AppError(422, "future_plan", "This outing hasn't started yet.")
    old = {s["place_id"] for s in (row.details or {}).get("stops", [])}
    validate_places(
        db,
        row.group_id,
        {s.place_id for s in payload.stops if s.place_id and str(s.place_id) not in old},
    )
    row.details = payload.model_dump(mode="json", exclude={"state", "revision"})
    row.state = payload.state
    db.add(row)
    db.commit()
    return {"id": row.id}


@router.post("/outings", status_code=201)
def create(payload: Plan, db: DB, actor: Member):
    row = Outing(
        group_id=actor.group_id,
        author=actor.user_id,
        contributions={
            str(actor.user_id): {"vote": True} if payload.state == "idea" else {"rsvp": "going"}
        },
    )
    return persist(db, row, payload)


@router.patch("/outings/{outing_id}")
def update(payload: Plan, row: Current, db: DB, actor: Member):
    if row.revision != payload.revision:
        raise AppError(409, "changed", "Another friend edited this plan. Refresh and try again.")
    if (
        row.state == "completed"
        or row.state == "planned"
        and payload.state == "idea"
        or row.state == "idea"
        and payload.state == "completed"
    ):
        raise AppError(409, "invalid_transition", "Check the current outing status.")
    if row.state == "idea" and payload.state == "planned":
        key = str(actor.user_id)
        row.contributions = {
            **row.contributions,
            key: {**row.contributions.get(key, {}), "rsvp": "going"},
        }
    row.revision += 1
    return persist(db, row, payload)


@router.delete("/outings/{outing_id}", status_code=204)
def delete(row: Current, actor: Member, db: DB):
    check_author(row.author, actor)
    db.delete(row)
    db.commit()
    return Response(status_code=204)


@router.patch("/outings/{outing_id}/me", status_code=204)
def respond(row: Current, actor: Member, payload: Contribution, db: DB):
    key = str(actor.user_id)
    values = payload.model_dump(mode="json", exclude_unset=True)
    allowed = {
        "idea": {"vote", "availability", "slots", "limit"},
        "planned": {"rsvp", "availability", "spent"},
        "completed": {"memory", "spent"},
    }[row.state]
    if not values.keys() <= allowed:
        raise AppError(409, "invalid_response", "Refresh to see the current outing status.")
    row.contributions = {**row.contributions, key: {**row.contributions.get(key, {}), **values}}
    db.commit()
    return Response(status_code=204)


@router.get("/marks")
def marks(actor: Member, db: DB):
    rows = db.scalars(select(PlaceMark).where(PlaceMark.group_id == actor.group_id))
    return [
        {
            "place_id": m.place_id,
            "user_id": m.user_id,
            "note": m.note,
            "favorite": m.favorite if actor.user_id == m.user_id else False,
            "visited": m.visited,
        }
        for m in rows
        if m.note or m.visited or actor.user_id == m.user_id
    ]


@router.patch("/marks/{place_id}", status_code=204)
def mark(place_id: UUID, actor: Member, payload: Mark, db: DB):
    validate_places(db, actor.group_id, {place_id})
    key = (actor.group_id, place_id, actor.user_id)
    row = db.get(PlaceMark, key, with_for_update=True) or PlaceMark(
        group_id=actor.group_id, place_id=place_id, user_id=actor.user_id
    )
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(row, field, value)
    db.add(row)
    db.commit()
    return Response(status_code=204)


@router.post("/outings/{outing_id}/photos", status_code=201)
def upload(row: Current, actor: Member, payload: ImageUpload, db: DB):
    if row.state != "completed":
        raise AppError(409, "incomplete", "Complete this outing first.")
    if (
        db.scalar(
            select(func.count()).select_from(Photograph).where(Photograph.outing_id == row.id)
        )
        >= 40
    ):
        raise AppError(409, "album_full", "This album has reached 40 photos.")
    try:
        with Image.open(
            BytesIO(b64decode(payload.data, validate=True)), formats=["JPEG", "PNG", "WEBP"]
        ) as img:
            if img.width * img.height > 16000000:
                raise ValueError()
            img.thumbnail((1800, 1800))
            buf = BytesIO()
            ImageOps.exif_transpose(img).convert("RGB").save(buf, "JPEG", quality=84)
    except (ValueError, OSError, Image.DecompressionBombError, SyntaxError):
        raise AppError(422, "invalid_photo", "Choose a smaller JPEG, PNG or WebP image.") from None
    photo = Photograph(outing_id=row.id, author=actor.user_id, jpeg=buf.getvalue())
    db.add(photo)
    db.commit()
    return {"id": photo.id}


def find_photo(photo_id: UUID, outing_id: UUID, group_id: UUID, db: DB) -> Photograph:
    photo = db.scalar(
        select(Photograph)
        .join(Outing)
        .where(Outing.group_id == group_id, Outing.id == outing_id, Photograph.id == photo_id)
    )
    if not photo:
        raise AppError(404, "photo_not_found", "Photo unavailable.")
    return photo


Photo = Annotated[Photograph, Depends(find_photo)]


@router.get("/outings/{outing_id}/photos/{photo_id}")
def image(photo: Photo):
    return Response(
        photo.jpeg, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"}
    )


@router.delete("/outings/{outing_id}/photos/{photo_id}", status_code=204)
def remove_photo(photo: Photo, actor: Member, db: DB):
    check_author(photo.author, actor)
    db.delete(photo)
    db.commit()
    return Response(status_code=204)
