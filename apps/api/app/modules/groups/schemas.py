"""Pydantic schemas for groups, members and invitations."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.groups.models import InvitationStatus, MemberRole
from app.modules.places.models import DiscoveryCategory

InvitableRole = Literal["admin", "member"]


def _clean_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=500)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Group name must not be empty.")
        return cleaned

    @field_validator("description")
    @classmethod
    def _strip_description(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)


class GroupUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=500)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Group name must not be empty.")
        return cleaned

    @field_validator("description")
    @classmethod
    def _strip_description(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)


class GroupRead(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    is_private: bool
    owner_id: uuid.UUID
    role: MemberRole
    member_count: int
    created_at: datetime
    updated_at: datetime


class MemberRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: uuid.UUID
    display_name: str
    avatar_url: str | None
    role: MemberRole
    joined_at: datetime


class OwnershipTransfer(BaseModel):
    user_id: uuid.UUID


class InvitationCreate(BaseModel):
    reusable: bool = False
    role: InvitableRole = "member"
    expires_in_hours: int | None = Field(default=None, ge=1, le=720)


class InvitationCreated(BaseModel):
    reusable: bool
    id: uuid.UUID
    group_id: uuid.UUID
    role: MemberRole
    token: str
    expires_at: datetime
    created_at: datetime


class InvitationRead(BaseModel):
    reusable: bool
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    group_id: uuid.UUID
    role: MemberRole
    status: InvitationStatus
    invited_by_id: uuid.UUID | None
    expires_at: datetime
    responded_at: datetime | None
    created_at: datetime


class InvitationPreview(BaseModel):
    reusable: bool
    group_name: str
    group_description: str | None
    member_count: int
    inviter_display_name: str | None
    role: MemberRole
    status: InvitationStatus
    valid: bool
    expires_at: datetime


class InvitationAccept(BaseModel):
    token: str = Field(min_length=1, max_length=512)


class Preferences(BaseModel):
    budget_max: int | None = Field(default=None, ge=0, le=10000000)
    preferred_categories: list[DiscoveryCategory] = Field(default_factory=list, max_length=6)
