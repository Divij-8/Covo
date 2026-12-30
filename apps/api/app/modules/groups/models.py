"""Group, membership, invitation and preference models."""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, str_enum
from app.modules.users.models import User


class MemberRole(StrEnum):
    OWNER = "owner"
    ADMIN = "admin"
    MEMBER = "member"


class InvitationStatus(StrEnum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    DECLINED = "declined"
    REVOKED = "revoked"
    EXPIRED = "expired"


class Group(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A private friend group. Private by default; never a public profile."""

    __tablename__ = "groups"
    __table_args__ = (
        CheckConstraint("length(name) > 0", name="ck_groups_name_not_empty"),
        Index("ix_groups_owner_id", "owner_id"),
    )

    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_private: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    owner_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )

    owner: Mapped[User] = relationship("User", foreign_keys=[owner_id])
    members: Mapped[list["GroupMember"]] = relationship(
        back_populates="group", cascade="all, delete-orphan"
    )
    invitations: Mapped[list["GroupInvitation"]] = relationship(
        back_populates="group", cascade="all, delete-orphan"
    )
    preference: Mapped["GroupPreference | None"] = relationship(
        back_populates="group", cascade="all, delete-orphan", uselist=False
    )


class GroupMember(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Explicit membership of a user in a group, with a role."""

    __tablename__ = "group_members"
    __table_args__ = (
        UniqueConstraint("group_id", "user_id", name="uq_group_members_group_id_user_id"),
        CheckConstraint(
            "role IN ('owner', 'admin', 'member')", name="ck_group_members_role_valid"
        ),
        Index("ix_group_members_user_id", "user_id"),
        Index(
            "uq_group_members_one_owner",
            "group_id",
            unique=True,
            postgresql_where=text("role = 'owner'"),
            sqlite_where=text("role = 'owner'"),
        ),
    )

    group_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    role: Mapped[MemberRole] = mapped_column(
        str_enum(MemberRole),
        nullable=False,
        default=MemberRole.MEMBER,
        server_default=MemberRole.MEMBER.value,
    )

    group: Mapped[Group] = relationship(back_populates="members")
    user: Mapped[User] = relationship("User")


class GroupInvitation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """An invitation to join a private group.

    Only a hash of the invitation token is stored, never the raw token.
    """

    __tablename__ = "group_invitations"
    __table_args__ = (
        CheckConstraint("NOT reusable OR role = 'member'", name="ck_reusable_member"),
        CheckConstraint("role <> 'owner'", name="ck_group_invitations_role_not_owner"),
        CheckConstraint(
            "role IN ('admin', 'member')", name="ck_group_invitations_role_valid"
        ),
        CheckConstraint(
            "status IN ('pending', 'accepted', 'declined', 'revoked', 'expired')",
            name="ck_group_invitations_status_valid",
        ),
        Index("ix_group_invitations_group_id_status", "group_id", "status"),
        Index("ix_group_invitations_invited_by_id", "invited_by_id"),
        Index("ix_group_invitations_accepted_by_id", "accepted_by_id"),
    )

    group_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("groups.id", ondelete="CASCADE"), nullable=False
    )
    invited_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    accepted_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    invitee_email: Mapped[str | None] = mapped_column(String(254), nullable=True)
    reusable: Mapped[bool] = mapped_column(default=False, server_default="false")
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    role: Mapped[MemberRole] = mapped_column(
        str_enum(MemberRole),
        nullable=False,
        default=MemberRole.MEMBER,
        server_default=MemberRole.MEMBER.value,
    )
    status: Mapped[InvitationStatus] = mapped_column(
        str_enum(InvitationStatus),
        nullable=False,
        default=InvitationStatus.PENDING,
        server_default=InvitationStatus.PENDING.value,
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    responded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    group: Mapped[Group] = relationship(back_populates="invitations")
    invited_by: Mapped[User | None] = relationship("User", foreign_keys=[invited_by_id])
    accepted_by: Mapped[User | None] = relationship("User", foreign_keys=[accepted_by_id])


class GroupPreference(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Shared defaults a group uses when planning outings."""

    __tablename__ = "group_preferences"
    __table_args__ = (
        UniqueConstraint("group_id", name="uq_group_preferences_group_id"),
        CheckConstraint("length(currency) = 3", name="ck_group_preferences_currency_length"),
        CheckConstraint(
            "budget_min IS NULL OR budget_min >= 0", name="ck_group_preferences_budget_min"
        ),
        CheckConstraint(
            "budget_max IS NULL OR budget_max >= 0", name="ck_group_preferences_budget_max"
        ),
        CheckConstraint(
            "budget_min IS NULL OR budget_max IS NULL OR budget_min <= budget_max",
            name="ck_group_preferences_budget_range",
        ),
    )

    group_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("groups.id", ondelete="CASCADE"), nullable=False
    )
    default_city: Mapped[str | None] = mapped_column(String(80), nullable=True)
    currency: Mapped[str] = mapped_column(
        String(3), nullable=False, default="INR", server_default="INR"
    )
    budget_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    budget_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    preferred_categories: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        nullable=False,
        default=list,
        server_default=text("'[]'"),
    )

    group: Mapped[Group] = relationship(back_populates="preference")
