"""Group and invitation business rules.

Every function takes the acting local user and enforces membership, roles and
invitation validity on the server. The API never trusts a user id from the
request body for identity.
"""

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError
from app.modules.groups.models import (
    Group,
    GroupInvitation,
    GroupMember,
    InvitationStatus,
    MemberRole,
)
from app.modules.groups.schemas import (
    GroupCreate,
    GroupRead,
    GroupUpdate,
    InvitationCreated,
    InvitationPreview,
    InvitationRead,
    MemberRead,
)
from app.modules.users.models import User


def _as_utc(value: datetime) -> datetime:
    """Treat naive datetimes (SQLite) as UTC so expiry checks are consistent."""
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def hash_invitation_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _member_count(db: Session, group_id: uuid.UUID) -> int:
    count = db.scalar(
        select(func.count()).select_from(GroupMember).where(GroupMember.group_id == group_id)
    )
    return int(count or 0)


def _to_group_read(db: Session, group: Group, role: MemberRole) -> GroupRead:
    return GroupRead(
        id=group.id,
        name=group.name,
        description=group.description,
        is_private=group.is_private,
        owner_id=group.owner_id,
        role=role,
        member_count=_member_count(db, group.id),
        created_at=group.created_at,
        updated_at=group.updated_at,
    )


def require_membership(db: Session, group_id: uuid.UUID, user_id: uuid.UUID) -> GroupMember:
    membership = db.scalar(
        select(GroupMember).where(
            GroupMember.group_id == group_id, GroupMember.user_id == user_id
        )
    )
    if membership is None:
        # Hide group existence from people who do not belong to it.
        raise AppError(404, "group_not_found", "Group not found.")
    return membership


def require_manager(membership: GroupMember) -> None:
    if membership.role not in (MemberRole.OWNER, MemberRole.ADMIN):
        raise AppError(403, "forbidden", "Only group owners and admins can do this.")


def _effective_status(invitation: GroupInvitation, now: datetime) -> InvitationStatus:
    if invitation.status is InvitationStatus.PENDING and _as_utc(invitation.expires_at) <= now:
        return InvitationStatus.EXPIRED
    return invitation.status


def _to_invitation_read(invitation: GroupInvitation, now: datetime) -> InvitationRead:
    return InvitationRead(
        id=invitation.id,
        group_id=invitation.group_id,
        role=invitation.role,
        reusable=invitation.reusable,
        status=_effective_status(invitation, now),
        invited_by_id=invitation.invited_by_id,
        expires_at=invitation.expires_at,
        responded_at=invitation.responded_at,
        created_at=invitation.created_at,
    )


# --------------------------------------------------------------------------- groups


def create_group(db: Session, user: User, payload: GroupCreate) -> GroupRead:
    group = Group(
        name=payload.name,
        description=payload.description,
        is_private=True,
        owner_id=user.id,
    )
    db.add(group)
    try:
        db.flush()
        db.add(GroupMember(group_id=group.id, user_id=user.id, role=MemberRole.OWNER))
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(group)
    return _to_group_read(db, group, MemberRole.OWNER)


def list_groups(db: Session, user: User) -> list[GroupRead]:
    member_count = (
        select(func.count())
        .select_from(GroupMember)
        .where(GroupMember.group_id == Group.id)
        .correlate(Group)
        .scalar_subquery()
    )
    rows = db.execute(
        select(Group, GroupMember.role, member_count)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .where(GroupMember.user_id == user.id)
        .order_by(Group.created_at.asc())
    ).all()
    return [
        GroupRead(
            id=group.id,
            name=group.name,
            description=group.description,
            is_private=group.is_private,
            owner_id=group.owner_id,
            role=role,
            member_count=int(count or 0),
            created_at=group.created_at,
            updated_at=group.updated_at,
        )
        for group, role, count in rows
    ]


def get_group(db: Session, user: User, group_id: uuid.UUID) -> GroupRead:
    membership = require_membership(db, group_id, user.id)
    group = db.get(Group, group_id)
    if group is None:
        raise AppError(404, "group_not_found", "Group not found.")
    return _to_group_read(db, group, membership.role)


def update_group(
    db: Session, user: User, group_id: uuid.UUID, payload: GroupUpdate
) -> GroupRead:
    membership = require_membership(db, group_id, user.id)
    require_manager(membership)
    group = db.get(Group, group_id)
    if group is None:
        raise AppError(404, "group_not_found", "Group not found.")

    fields = payload.model_fields_set
    if "name" in fields:
        if payload.name is None:
            raise AppError(422, "validation_error", "Group name must not be empty.")
        group.name = payload.name
    if "description" in fields:
        group.description = payload.description
    db.commit()
    db.refresh(group)
    return _to_group_read(db, group, membership.role)


def list_members(db: Session, user: User, group_id: uuid.UUID) -> list[MemberRead]:
    require_membership(db, group_id, user.id)
    rows = db.execute(
        select(GroupMember, User)
        .join(User, User.id == GroupMember.user_id)
        .where(GroupMember.group_id == group_id)
        .order_by(GroupMember.created_at.asc())
    ).all()
    return [
        MemberRead(
            user_id=member.user_id,
            display_name=member_user.display_name,
            avatar_url=member_user.avatar_url,
            role=member.role,
            joined_at=member.created_at,
        )
        for member, member_user in rows
    ]


def leave_group(db: Session, user: User, group_id: uuid.UUID) -> None:
    membership = require_membership(db, group_id, user.id)
    if membership.role is MemberRole.OWNER:
        raise AppError(
            409,
            "owner_cannot_leave",
            "Transfer ownership to another member before leaving the group.",
        )
    db.delete(membership)
    db.commit()


def remove_member(
    db: Session, user: User, group_id: uuid.UUID, target_user_id: uuid.UUID
) -> None:
    actor = require_membership(db, group_id, user.id)
    require_manager(actor)
    if target_user_id == user.id:
        raise AppError(409, "cannot_remove_self", "Use the leave group action instead.")
    target = db.scalar(
        select(GroupMember).where(
            GroupMember.group_id == group_id, GroupMember.user_id == target_user_id
        )
    )
    if target is None:
        raise AppError(404, "member_not_found", "Member not found.")
    if target.role is MemberRole.OWNER:
        raise AppError(409, "cannot_remove_owner", "The group owner cannot be removed.")
    if actor.role is MemberRole.ADMIN and target.role is MemberRole.ADMIN:
        raise AppError(403, "forbidden", "Only the owner can remove an admin.")
    db.delete(target)
    db.commit()


def transfer_ownership(
    db: Session, user: User, group_id: uuid.UUID, target_user_id: uuid.UUID
) -> GroupRead:
    actor = require_membership(db, group_id, user.id)
    if actor.role is not MemberRole.OWNER:
        raise AppError(403, "forbidden", "Only the group owner can transfer ownership.")
    if target_user_id == user.id:
        raise AppError(409, "invalid_ownership_transfer", "You already own this group.")
    target = db.scalar(
        select(GroupMember).where(
            GroupMember.group_id == group_id, GroupMember.user_id == target_user_id
        )
    )
    if target is None:
        raise AppError(404, "member_not_found", "Member not found.")
    group = db.get(Group, group_id)
    if group is None:
        raise AppError(404, "group_not_found", "Group not found.")

    try:
        # Demote the old owner first so the one-owner-per-group index holds.
        actor.role = MemberRole.ADMIN
        db.flush()
        target.role = MemberRole.OWNER
        group.owner_id = target.user_id
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(group)
    return _to_group_read(db, group, MemberRole.ADMIN)


# ---------------------------------------------------------------------- invitations


def create_invitation(
    db: Session,
    user: User,
    group_id: uuid.UUID,
    role: str,
    expires_in_hours: int | None,
    settings: Settings,
    *,
    reusable: bool = False,
) -> InvitationCreated:
    actor = require_membership(db, group_id, user.id)
    require_manager(actor)
    if role not in (MemberRole.ADMIN.value, MemberRole.MEMBER.value):
        raise AppError(422, "validation_error", "Invitations can only grant admin or member roles.")
    if reusable and role != MemberRole.MEMBER.value:
        raise AppError(422, "validation_error", "Only member invitations can be reusable.")
    hours = expires_in_hours or settings.invitation_default_expiry_hours
    if hours < 1 or hours > settings.invitation_max_expiry_hours:
        raise AppError(
            422,
            "validation_error",
            f"Invitation expiry must be between 1 and {settings.invitation_max_expiry_hours} hours.",
        )

    token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    invitation = GroupInvitation(
        group_id=group_id,
        invited_by_id=user.id,
        token_hash=hash_invitation_token(token),
        reusable=reusable,
        role=MemberRole(role),
        status=InvitationStatus.PENDING,
        expires_at=now + timedelta(hours=hours),
    )
    db.add(invitation)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(invitation)
    return InvitationCreated(
        id=invitation.id,
        group_id=invitation.group_id,
        role=invitation.role,
        reusable=invitation.reusable,
        token=token,
        expires_at=invitation.expires_at,
        created_at=invitation.created_at,
    )


def list_invitations(
    db: Session, user: User, group_id: uuid.UUID
) -> list[InvitationRead]:
    actor = require_membership(db, group_id, user.id)
    require_manager(actor)
    now = datetime.now(UTC)
    invitations = db.scalars(
        select(GroupInvitation)
        .where(GroupInvitation.group_id == group_id)
        .order_by(GroupInvitation.created_at.desc())
    ).all()
    return [_to_invitation_read(invitation, now) for invitation in invitations]


def preview_invitation(db: Session, token: str) -> InvitationPreview:
    token_hash = hash_invitation_token(token)
    invitation = db.scalar(
        select(GroupInvitation).where(GroupInvitation.token_hash == token_hash)
    )
    if invitation is None:
        raise AppError(404, "invitation_not_found", "Invitation not found.")
    now = datetime.now(UTC)
    status = _effective_status(invitation, now)
    if status is InvitationStatus.EXPIRED and invitation.status is InvitationStatus.PENDING:
        # Conditional update: never overwrite a simultaneous acceptance.
        db.execute(
            update(GroupInvitation)
            .where(
                GroupInvitation.id == invitation.id,
                GroupInvitation.status == InvitationStatus.PENDING,
                GroupInvitation.expires_at <= now,
            )
            .values(status=InvitationStatus.EXPIRED, responded_at=now)
            .execution_options(synchronize_session=False)
        )
        db.commit()

    group = db.get(Group, invitation.group_id)
    if group is None:
        raise AppError(404, "invitation_not_found", "Invitation not found.")
    inviter_name: str | None = None
    if invitation.invited_by_id is not None:
        inviter = db.get(User, invitation.invited_by_id)
        inviter_name = inviter.display_name if inviter is not None else None
    return InvitationPreview(
        group_name=group.name,
        group_description=group.description,
        member_count=_member_count(db, group.id),
        inviter_display_name=inviter_name,
        role=invitation.role,
        reusable=invitation.reusable,
        status=status,
        valid=status is InvitationStatus.PENDING,
        expires_at=invitation.expires_at,
    )


def _raise_invitation_error(db: Session, token_hash: str, now: datetime) -> None:
    db.expire_all()
    invitation = db.scalar(
        select(GroupInvitation).where(GroupInvitation.token_hash == token_hash)
    )
    if invitation is None:
        raise AppError(404, "invitation_not_found", "Invitation not found.")
    if invitation.status is InvitationStatus.PENDING:
        if _as_utc(invitation.expires_at) <= now:
            # Persist the lazy expiry without overwriting a concurrent acceptance.
            db.execute(
                update(GroupInvitation)
                .where(
                    GroupInvitation.id == invitation.id,
                    GroupInvitation.status == InvitationStatus.PENDING,
                )
                .values(status=InvitationStatus.EXPIRED, responded_at=now)
                .execution_options(synchronize_session=False)
            )
            db.commit()
            raise AppError(410, "invitation_expired", "This invitation has expired.")
        raise AppError(409, "invitation_not_pending", "This invitation is no longer available.")
    if invitation.status is InvitationStatus.EXPIRED:
        raise AppError(410, "invitation_expired", "This invitation has expired.")
    if invitation.status is InvitationStatus.ACCEPTED:
        raise AppError(409, "invitation_already_used", "This invitation has already been used.")
    if invitation.status is InvitationStatus.REVOKED:
        raise AppError(410, "invitation_revoked", "This invitation has been revoked.")
    raise AppError(409, "invitation_not_pending", "This invitation is no longer available.")


def accept_invitation(db: Session, user: User, token: str) -> GroupRead:
    token_hash = hash_invitation_token(token)
    now = datetime.now(UTC)

    invitation = db.scalar(
        select(GroupInvitation).where(GroupInvitation.token_hash == token_hash)
    )
    if invitation is None:
        raise AppError(404, "invitation_not_found", "Invitation not found.")

    early_status = _effective_status(invitation, now)
    if early_status is not InvitationStatus.PENDING:
        _raise_invitation_error(db, token_hash, now)

    existing = db.scalar(
        select(GroupMember).where(
            GroupMember.group_id == invitation.group_id, GroupMember.user_id == user.id
        )
    )
    if existing is not None:
        raise AppError(409, "already_member", "You are already a member of this group.")

    user_id = user.id
    reusable = invitation.reusable
    # End the read transaction before the conditional claim so concurrent
    # acceptances never wait on an old snapshot, and the claim is atomic.
    db.rollback()

    # Lock even reusable links with a conditional write. Revocation and joining
    # serialize on this row. The membership unique key guards duplicate joins.
    changes = {"status": InvitationStatus.PENDING} if reusable else {
        "status": InvitationStatus.ACCEPTED,
        "responded_at": now,
        "accepted_by_id": user_id,
    }
    claim = (
        update(GroupInvitation)
        .where(
            GroupInvitation.token_hash == token_hash,
            GroupInvitation.reusable == reusable,
            GroupInvitation.status == InvitationStatus.PENDING,
            GroupInvitation.expires_at > now,
        )
        .values(**changes)
        .returning(GroupInvitation.group_id, GroupInvitation.role)
        .execution_options(synchronize_session=False)
    )
    row = db.execute(claim).first()
    if row is None:
        _raise_invitation_error(db, token_hash, now)

    group_id, role = row
    db.add(GroupMember(group_id=group_id, user_id=user_id, role=MemberRole(role)))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "already_member", "You are already a member of this group.") from None
    except Exception:
        db.rollback()
        raise

    group = db.get(Group, group_id)
    if group is None:
        raise AppError(404, "group_not_found", "Group not found.")
    return _to_group_read(db, group, MemberRole(role))


def revoke_invitation(
    db: Session, user: User, group_id: uuid.UUID, invitation_id: uuid.UUID
) -> InvitationRead:
    actor = require_membership(db, group_id, user.id)
    require_manager(actor)
    invitation = db.scalar(
        select(GroupInvitation).where(
            GroupInvitation.id == invitation_id, GroupInvitation.group_id == group_id
        )
    )
    if invitation is None:
        raise AppError(404, "invitation_not_found", "Invitation not found.")
    now = datetime.now(UTC)
    revoked = db.execute(
        update(GroupInvitation)
        .where(
            GroupInvitation.id == invitation_id,
            GroupInvitation.group_id == group_id,
            GroupInvitation.status == InvitationStatus.PENDING,
            GroupInvitation.expires_at > now,
        )
        .values(status=InvitationStatus.REVOKED, responded_at=now)
        .returning(GroupInvitation.id)
        .execution_options(synchronize_session=False)
    ).first()
    if revoked is None:
        db.expire_all()
        current = db.scalar(
            select(GroupInvitation).where(
                GroupInvitation.id == invitation_id, GroupInvitation.group_id == group_id
            )
        )
        if current is None:
            raise AppError(404, "invitation_not_found", "Invitation not found.")
        if current.status is InvitationStatus.PENDING:
            db.execute(
                update(GroupInvitation)
                .where(
                    GroupInvitation.id == invitation_id,
                    GroupInvitation.status == InvitationStatus.PENDING,
                    GroupInvitation.expires_at <= now,
                )
                .values(status=InvitationStatus.EXPIRED, responded_at=now)
                .execution_options(synchronize_session=False)
            )
            db.commit()
        raise AppError(409, "invitation_not_pending", "Only active invitations can be revoked.")
    db.commit()
    db.expire_all()
    updated = db.scalar(
        select(GroupInvitation).where(GroupInvitation.id == invitation_id)
    )
    if updated is None:
        raise AppError(404, "invitation_not_found", "Invitation not found.")
    return _to_invitation_read(updated, now)
