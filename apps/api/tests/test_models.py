"""Core model tests against an in-memory SQLite database."""

from collections.abc import Generator
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.base import Base
from app.db.models import (
    Group,
    GroupInvitation,
    GroupMember,
    GroupPreference,
    GroupSavedPlace,
    Place,
    PlaceProviderData,
    User,
)
from app.modules.groups.models import InvitationStatus, MemberRole
from app.modules.places.models import DiscoveryCategory


@pytest.fixture
def session() -> Generator[Session, None, None]:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db_session:
        yield db_session


def test_all_core_tables_exist() -> None:
    assert set(Base.metadata.tables) == {
        "collections",
        "collection_places",
        "users",
        "login_notices",
        "outings",
        "outing_photos",
        "place_marks",
        "groups",
        "group_members",
        "group_invitations",
        "group_preferences",
        "places",
        "place_provider_data",
        "group_saved_places",
    }


def test_place_provider_data_is_replaceable_without_losing_covo_records(
    session: Session,
) -> None:
    owner = User(display_name="Asha", auth_subject="sub-place")
    group = Group(name="Places Crew", owner=owner)
    session.add_all([owner, group])
    session.flush()
    session.add(GroupMember(group=group, user=owner, role=MemberRole.OWNER))
    session.flush()

    place = Place(category=DiscoveryCategory.CAFES, created_by_user_id=owner.id)
    session.add(place)
    session.flush()
    snapshot = PlaceProviderData(
        place_id=place.id,
        provider="fixture",
        provider_place_id="fixture-cafe-1",
        name="Sample Corner Cafe (Fixture)",
        address="Sample address",
        latitude=17.43,
        longitude=78.40,
        rating=4.5,
        photo_refs=["fixture-photo-cafe"],
    )
    session.add(snapshot)
    session.flush()
    saved = GroupSavedPlace(group_id=group.id, place_id=place.id, saved_by_user_id=owner.id)
    session.add(saved)
    session.commit()

    # Replace provider data with a newer snapshot.
    snapshot.name = "Refreshed fixture name"
    snapshot.rating = 4.2
    session.commit()
    assert snapshot.name == "Refreshed fixture name"

    # Remove all provider data. Covo place and group save still exist.
    session.delete(snapshot)
    session.commit()
    assert session.get(Place, place.id) is not None
    saved_rows = session.scalars(select(GroupSavedPlace)).all()
    assert len(saved_rows) == 1
    assert saved_rows[0].place_id == place.id


def test_duplicate_save_is_rejected_by_the_database(session: Session) -> None:
    owner = User(display_name="Asha", auth_subject="sub-dup")
    group = Group(name="One Group", owner=owner)
    session.add_all([owner, group])
    session.flush()
    place = Place(category=DiscoveryCategory.FOOD)
    session.add(place)
    session.flush()
    session.add_all(
        [
            GroupSavedPlace(group_id=group.id, place_id=place.id),
            GroupSavedPlace(group_id=group.id, place_id=place.id),
        ]
    )
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_user_gets_uuid_and_timestamps(session: Session) -> None:
    user = User(display_name="Asha")
    session.add(user)
    session.commit()
    session.refresh(user)

    assert user.id is not None
    assert user.created_at is not None
    assert user.updated_at is not None
    assert user.auth_subject is None


def test_group_is_private_by_default_and_has_owner(session: Session) -> None:
    owner = User(display_name="Asha", auth_subject="sub-1")
    group = Group(name="Hyderabad Crew", owner=owner)
    session.add(group)
    session.commit()
    session.refresh(group)

    assert group.is_private is True
    assert group.owner_id == owner.id


def test_user_can_belong_to_multiple_groups(session: Session) -> None:
    user = User(display_name="Asha")
    group_one = Group(name="Crew One", owner=user)
    group_two = Group(name="Crew Two", owner=user)
    session.add_all([user, group_one, group_two])
    session.flush()

    session.add_all(
        [
            GroupMember(group=group_one, user=user, role=MemberRole.OWNER),
            GroupMember(group=group_two, user=user, role=MemberRole.OWNER),
        ]
    )
    session.commit()

    memberships = session.scalars(select(GroupMember).where(GroupMember.user_id == user.id)).all()
    assert len(memberships) == 2


def test_membership_is_unique_per_group_and_user(session: Session) -> None:
    user = User(display_name="Asha")
    group = Group(name="Crew", owner=user)
    session.add_all([user, group])
    session.flush()
    session.add_all(
        [
            GroupMember(group=group, user=user, role=MemberRole.OWNER),
            GroupMember(group=group, user=user, role=MemberRole.MEMBER),
        ]
    )
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_member_role_defaults_to_member(session: Session) -> None:
    user = User(display_name="Asha")
    group = Group(name="Crew", owner=user)
    session.add_all([user, group])
    session.flush()
    member = GroupMember(group=group, user=user)
    session.add(member)
    session.commit()
    session.refresh(member)
    assert member.role is MemberRole.MEMBER


def test_group_preferences_are_one_to_one(session: Session) -> None:
    user = User(display_name="Asha")
    group = Group(name="Crew", owner=user)
    session.add_all([user, group])
    session.flush()
    preference = GroupPreference(group=group, default_city="Hyderabad")
    session.add(preference)
    session.commit()
    session.refresh(group)
    assert group.preference is not None
    assert group.preference.default_city == "Hyderabad"
    assert group.preference.currency == "INR"


def test_invitation_stores_token_hash_and_pending_status(session: Session) -> None:
    user = User(display_name="Asha")
    group = Group(name="Crew", owner=user)
    session.add_all([user, group])
    session.flush()
    invitation = GroupInvitation(
        group=group,
        token_hash="a" * 64,
        expires_at=datetime.now(UTC) + timedelta(hours=1),
    )
    session.add(invitation)
    session.commit()
    session.refresh(invitation)
    assert invitation.status is InvitationStatus.PENDING
    assert invitation.role is MemberRole.MEMBER
