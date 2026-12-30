"""Verified caller identity produced by the auth dependency."""

from dataclasses import dataclass
from typing import Literal

AuthMethod = Literal["supabase_jwt", "dev_header"]


@dataclass(frozen=True, slots=True)
class AuthIdentity:
    """The authenticated caller. `subject` is the Supabase user id (`sub` claim).

    `email` and `display_name` are optional hints taken from verified token
    claims. They are only used to provision an initial local user row.
    """

    subject: str
    method: AuthMethod
    email: str | None = None
    display_name: str | None = None
    session_id: str | None = None
    password_time: int | None = None
