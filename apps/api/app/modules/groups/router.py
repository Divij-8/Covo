"""Group, membership and invitation endpoints."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.modules.groups import service
from app.modules.groups.models import Group, GroupPreference
from app.modules.groups.schemas import (
    GroupCreate,
    GroupRead,
    GroupUpdate,
    InvitationAccept,
    InvitationCreate,
    InvitationCreated,
    InvitationPreview,
    InvitationRead,
    MemberRead,
    OwnershipTransfer,
    Preferences,
)
from app.modules.users.models import User

groups_router = APIRouter(prefix="/groups", tags=["groups"])
invitations_router = APIRouter(prefix="/invitations", tags=["invitations"])


@groups_router.post("", response_model=GroupRead, status_code=status.HTTP_201_CREATED)
def create_group(
    payload: GroupCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> GroupRead:
    return service.create_group(db, user, payload)


@groups_router.get("", response_model=list[GroupRead])
def list_groups(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[GroupRead]:
    return service.list_groups(db, user)


@groups_router.get("/{group_id}", response_model=GroupRead)
def get_group(
    group_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> GroupRead:
    return service.get_group(db, user, group_id)


@groups_router.patch("/{group_id}", response_model=GroupRead)
def update_group(
    group_id: uuid.UUID,
    payload: GroupUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> GroupRead:
    return service.update_group(db, user, group_id, payload)


@groups_router.get("/{group_id}/members", response_model=list[MemberRead])
def list_members(
    group_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[MemberRead]:
    return service.list_members(db, user, group_id)


@groups_router.delete("/{group_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    group_id: uuid.UUID,
    user_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    service.remove_member(db, user, group_id, user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@groups_router.post("/{group_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave_group(
    group_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    service.leave_group(db, user, group_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@groups_router.post("/{group_id}/transfer-ownership", response_model=GroupRead)
def transfer_ownership(
    group_id: uuid.UUID,
    payload: OwnershipTransfer,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> GroupRead:
    return service.transfer_ownership(db, user, group_id, payload.user_id)


@groups_router.post(
    "/{group_id}/invitations",
    response_model=InvitationCreated,
    status_code=status.HTTP_201_CREATED,
)
def create_invitation(
    group_id: uuid.UUID,
    payload: InvitationCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> InvitationCreated:
    return service.create_invitation(
        db, user, group_id, payload.role, payload.expires_in_hours, settings,
        reusable=payload.reusable,
    )


@groups_router.get("/{group_id}/invitations", response_model=list[InvitationRead])
def list_invitations(
    group_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[InvitationRead]:
    return service.list_invitations(db, user, group_id)


@groups_router.post("/{group_id}/invitations/{invitation_id}/revoke", response_model=InvitationRead)
def revoke_invitation(
    group_id: uuid.UUID,
    invitation_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> InvitationRead:
    return service.revoke_invitation(db, user, group_id, invitation_id)


@invitations_router.get("/{token}/preview", response_model=InvitationPreview)
def preview_invitation(
    token: str,
    db: Annotated[Session, Depends(get_db)],
) -> InvitationPreview:
    return service.preview_invitation(db, token)


@invitations_router.post("/accept", response_model=GroupRead)
def accept_invitation(
    payload: InvitationAccept,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> GroupRead:
    return service.accept_invitation(db, user, payload.token)


@groups_router.get("/{group_id}/preferences")
def preferences(
    group_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Preferences:
    service.require_membership(db, group_id, user.id)
    row = db.scalar(select(GroupPreference).where(GroupPreference.group_id == group_id))
    return Preferences.model_validate(row, from_attributes=True) if row else Preferences()


@groups_router.patch("/{group_id}/preferences")
def update_preferences(
    group_id: uuid.UUID,
    payload: Preferences,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Preferences:
    service.require_manager(service.require_membership(db, group_id, user.id))
    db.scalar(select(Group).where(Group.id == group_id).with_for_update())
    row = db.scalar(
        select(GroupPreference).where(GroupPreference.group_id == group_id)
    ) or GroupPreference(group_id=group_id)
    row.budget_max = payload.budget_max
    row.preferred_categories = list(dict.fromkeys(payload.preferred_categories))
    db.add(row)
    db.commit()
    return payload
