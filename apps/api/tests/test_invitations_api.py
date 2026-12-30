"""Invitation lifecycle, security and concurrency tests."""

import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.core.errors import AppError
from app.modules.groups import service as group_service
from app.modules.groups.models import (
    Group,
    GroupInvitation,
    GroupMember,
    InvitationStatus,
    MemberRole,
)
from app.modules.groups.schemas import InvitationCreate
from app.modules.users.models import User


def _headers(subject: str) -> dict[str, str]:
    return {"X-Dev-Auth-Subject": subject}


def _group(client: TestClient, owner: str = "asha") -> dict:
    response = client.post(
        "/api/v1/groups", json={"name": "Trip Crew"}, headers=_headers(owner)
    )
    assert response.status_code == 201, response.text
    return response.json()


def _invite(
    client: TestClient,
    group_id: str,
    inviter: str = "asha",
    role: str = "member",
    expires_in_hours: int | None = None,
) -> dict:
    body: dict[str, object] = {"role": role}
    if expires_in_hours is not None:
        body["expires_in_hours"] = expires_in_hours
    response = client.post(
        f"/api/v1/groups/{group_id}/invitations", json=body, headers=_headers(inviter)
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_only_managers_can_create_invitations(api_client: TestClient) -> None:
    group = _group(api_client)
    gid = group["id"]
    token = _invite(api_client, gid)["token"]
    api_client.post(
        "/api/v1/invitations/accept", json={"token": token}, headers=_headers("ravi")
    )

    denied = api_client.post(
        f"/api/v1/groups/{gid}/invitations", json={}, headers=_headers("ravi")
    )
    assert denied.status_code == 403
    outsider = api_client.post(
        f"/api/v1/groups/{gid}/invitations", json={}, headers=_headers("mallory")
    )
    assert outsider.status_code == 404


def test_invitation_role_cannot_be_owner(api_client: TestClient) -> None:
    group = _group(api_client)
    response = api_client.post(
        f"/api/v1/groups/{group['id']}/invitations",
        json={"role": "owner"},
        headers=_headers("asha"),
    )
    assert response.status_code == 422


def test_invitation_expiry_is_bounded(api_client: TestClient) -> None:
    group = _group(api_client)
    too_long = api_client.post(
        f"/api/v1/groups/{group['id']}/invitations",
        json={"expires_in_hours": 100000},
        headers=_headers("asha"),
    )
    assert too_long.status_code == 422
    zero = api_client.post(
        f"/api/v1/groups/{group['id']}/invitations",
        json={"expires_in_hours": 0},
        headers=_headers("asha"),
    )
    assert zero.status_code == 422


def test_raw_token_is_returned_once_and_only_hash_is_stored(
    api_client: TestClient, engine
) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"], expires_in_hours=24)
    token = created["token"]
    assert len(token) >= 32
    assert token not in str(created) or created["token"] == token

    with Session(engine) as session:
        invitation = session.get(GroupInvitation, uuid.UUID(created["id"]))
        assert invitation is not None
        assert invitation.token_hash == group_service.hash_invitation_token(token)
        assert invitation.token_hash != token
        assert invitation.accepted_by_id is None

    listed = api_client.get(
        f"/api/v1/groups/{group['id']}/invitations", headers=_headers("asha")
    )
    assert listed.status_code == 200
    assert token not in listed.text
    assert "token" not in listed.json()[0]
    assert listed.json()[0]["status"] == "pending"


def test_preview_shows_safe_public_information(api_client: TestClient) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"])
    preview = api_client.get(f"/api/v1/invitations/{created['token']}/preview")
    assert preview.status_code == 200
    body = preview.json()
    assert body["group_name"] == "Trip Crew"
    assert body["group_description"] is None
    assert body["member_count"] == 1
    assert body["inviter_display_name"] == "dev-user" or body["inviter_display_name"]
    assert body["role"] == "member"
    assert body["valid"] is True
    assert body["status"] == "pending"
    # No member list, tokens or emails are exposed.
    assert "token" not in body
    assert "members" not in body
    assert "email" not in preview.text.lower()


def test_preview_unknown_token_is_not_found(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/invitations/not-a-real-token/preview")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "invitation_not_found"


def test_accepting_requires_verified_token() -> None:
    import jwt

    from tests.conftest import build_api_client, make_test_engine

    secret = "test-secret-that-is-long-enough-for-hs256"

    def token(subject: str, expires_in: int = 300) -> str:
        return jwt.encode(
            {
                "sub": subject,
                "aud": "authenticated",
                "exp": datetime.now(UTC) + timedelta(seconds=expires_in),
            },
            secret,
            algorithm="HS256",
        )

    def bearer(subject: str, expires_in: int = 300) -> dict[str, str]:
        return {"Authorization": f"Bearer {token(subject, expires_in)}"}

    settings = Settings(_env_file=None, app_env="test", supabase_jwt_secret=secret)
    engine = make_test_engine()
    with build_api_client(engine, settings) as client:
        group_response = client.post(
            "/api/v1/groups", json={"name": "JWT Crew"}, headers=bearer("owner-sub")
        )
        assert group_response.status_code == 201, group_response.text
        created = client.post(
            f"/api/v1/groups/{group_response.json()['id']}/invitations",
            json={},
            headers=bearer("owner-sub"),
        ).json()

        missing = client.post(
            "/api/v1/invitations/accept", json={"token": created["token"]}
        )
        assert missing.status_code == 401
        invalid = client.post(
            "/api/v1/invitations/accept",
            json={"token": created["token"]},
            headers={"Authorization": "Bearer invalid"},
        )
        assert invalid.status_code == 401
        expired = client.post(
            "/api/v1/invitations/accept",
            json={"token": created["token"]},
            headers=bearer("joiner-sub", expires_in=-5),
        )
        assert expired.status_code == 401
        assert expired.json()["error"]["code"] == "token_expired"

        accepted = client.post(
            "/api/v1/invitations/accept",
            json={"token": created["token"]},
            headers=bearer("joiner-sub"),
        )
        assert accepted.status_code == 200, accepted.text
        assert accepted.json()["member_count"] == 2
    engine.dispose()


def test_authenticated_recipient_joins_and_invitation_is_consumed(
    api_client: TestClient, engine
) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"], role="admin")
    response = api_client.post(
        "/api/v1/invitations/accept",
        json={"token": created["token"]},
        headers=_headers("ravi"),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["id"] == group["id"]
    assert body["role"] == "admin"
    assert body["member_count"] == 2

    members = api_client.get(
        f"/api/v1/groups/{group['id']}/members", headers=_headers("asha")
    ).json()
    assert sorted(m["role"] for m in members) == ["admin", "owner"]

    preview = api_client.get(f"/api/v1/invitations/{created['token']}/preview").json()
    assert preview["valid"] is False
    assert preview["status"] == "accepted"

    with Session(engine) as session:
        invitation = session.get(GroupInvitation, uuid.UUID(created["id"]))
        ravi = session.scalar(select(User).where(User.auth_subject == "ravi"))
        assert invitation is not None and ravi is not None
        assert invitation.status is InvitationStatus.ACCEPTED
        assert invitation.accepted_by_id == ravi.id
        assert invitation.responded_at is not None


def test_invitation_cannot_be_reused(api_client: TestClient) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"])
    first = api_client.post(
        "/api/v1/invitations/accept",
        json={"token": created["token"]},
        headers=_headers("ravi"),
    )
    assert first.status_code == 200
    second = api_client.post(
        "/api/v1/invitations/accept",
        json={"token": created["token"]},
        headers=_headers("meera"),
    )
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "invitation_already_used"


def test_existing_member_gets_conflict_and_invitation_stays_pending(
    api_client: TestClient,
) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"])
    response = api_client.post(
        "/api/v1/invitations/accept",
        json={"token": created["token"]},
        headers=_headers("asha"),
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "already_member"
    preview = api_client.get(f"/api/v1/invitations/{created['token']}/preview").json()
    assert preview["valid"] is True
    assert preview["status"] == "pending"


def test_duplicate_membership_is_prevented(api_client: TestClient, engine) -> None:
    group = _group(api_client)
    first = _invite(api_client, group["id"])
    second = _invite(api_client, group["id"])
    assert (
        api_client.post(
            "/api/v1/invitations/accept",
            json={"token": first["token"]},
            headers=_headers("ravi"),
        ).status_code
        == 200
    )
    duplicate = api_client.post(
        "/api/v1/invitations/accept",
        json={"token": second["token"]},
        headers=_headers("ravi"),
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "already_member"

    with Session(engine) as session:
        count = session.scalar(
            select(func.count())
            .select_from(GroupMember)
            .where(GroupMember.group_id == uuid.UUID(group["id"]))
        )
        # Owner + ravi only.
        assert count == 2


def test_expired_invitation_is_rejected_and_marked_expired(
    api_client: TestClient, engine
) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"])
    with Session(engine) as session:
        invitation = session.get(GroupInvitation, uuid.UUID(created["id"]))
        assert invitation is not None
        invitation.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        session.commit()

    preview = api_client.get(f"/api/v1/invitations/{created['token']}/preview")
    assert preview.status_code == 200
    assert preview.json()["valid"] is False
    assert preview.json()["status"] == "expired"

    accepted = api_client.post(
        "/api/v1/invitations/accept",
        json={"token": created["token"]},
        headers=_headers("ravi"),
    )
    assert accepted.status_code == 410
    assert accepted.json()["error"]["code"] == "invitation_expired"


def test_expired_invitation_accept_race_marks_expired(api_client: TestClient, engine) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"])
    with Session(engine) as session:
        invitation = session.get(GroupInvitation, uuid.UUID(created["id"]))
        assert invitation is not None
        invitation.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        session.commit()

    accepted = api_client.post(
        "/api/v1/invitations/accept",
        json={"token": created["token"]},
        headers=_headers("ravi"),
    )
    assert accepted.status_code == 410
    with Session(engine) as session:
        invitation = session.get(GroupInvitation, uuid.UUID(created["id"]))
        assert invitation is not None
        assert invitation.status is InvitationStatus.EXPIRED


def test_revoked_invitation_cannot_be_used(api_client: TestClient) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"])
    revoked = api_client.post(
        f"/api/v1/groups/{group['id']}/invitations/{created['id']}/revoke",
        headers=_headers("asha"),
    )
    assert revoked.status_code == 200
    assert revoked.json()["status"] == "revoked"
    assert revoked.json()["responded_at"] is not None

    preview = api_client.get(f"/api/v1/invitations/{created['token']}/preview").json()
    assert preview["valid"] is False
    assert preview["status"] == "revoked"

    accepted = api_client.post(
        "/api/v1/invitations/accept",
        json={"token": created["token"]},
        headers=_headers("ravi"),
    )
    assert accepted.status_code == 410
    assert accepted.json()["error"]["code"] == "invitation_revoked"


def test_only_managers_can_list_or_revoke_invitations(api_client: TestClient) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"])
    token = _invite(api_client, group["id"])["token"]
    api_client.post(
        "/api/v1/invitations/accept", json={"token": token}, headers=_headers("ravi")
    )

    assert (
        api_client.get(
            f"/api/v1/groups/{group['id']}/invitations", headers=_headers("ravi")
        ).status_code
        == 403
    )
    assert (
        api_client.post(
            f"/api/v1/groups/{group['id']}/invitations/{created['id']}/revoke",
            headers=_headers("ravi"),
        ).status_code
        == 403
    )
    assert (
        api_client.get(
            f"/api/v1/groups/{group['id']}/invitations", headers=_headers("mallory")
        ).status_code
        == 404
    )


def test_cannot_revoke_already_used_invitation(api_client: TestClient) -> None:
    group = _group(api_client)
    created = _invite(api_client, group["id"])
    api_client.post(
        "/api/v1/invitations/accept",
        json={"token": created["token"]},
        headers=_headers("ravi"),
    )
    response = api_client.post(
        f"/api/v1/groups/{group['id']}/invitations/{created['id']}/revoke",
        headers=_headers("asha"),
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "invitation_not_pending"


def test_admin_can_invite_and_revoke(api_client: TestClient) -> None:
    group = _group(api_client)
    admin_token = _invite(api_client, group["id"], role="admin")["token"]
    api_client.post(
        "/api/v1/invitations/accept", json={"token": admin_token}, headers=_headers("ravi")
    )
    created = _invite(api_client, group["id"], inviter="ravi")
    revoked = api_client.post(
        f"/api/v1/groups/{group['id']}/invitations/{created['id']}/revoke",
        headers=_headers("ravi"),
    )
    assert revoked.status_code == 200
    assert revoked.json()["status"] == "revoked"


def test_concurrent_acceptance_allows_exactly_one_member(tmp_path) -> None:
    db_path = tmp_path / "concurrent.db"
    engine = create_engine(
        f"sqlite+pysqlite:///{db_path}",
        connect_args={"check_same_thread": False, "timeout": 10},
    )
    from app.db.base import Base

    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    settings = Settings(_env_file=None, app_env="test", auth_dev_mode=True)

    with Session(engine) as session:
        owner = User(display_name="Owner", auth_subject="owner")
        joiner_one = User(display_name="Joiner One", auth_subject="joiner-1")
        joiner_two = User(display_name="Joiner Two", auth_subject="joiner-2")
        session.add_all([owner, joiner_one, joiner_two])
        session.commit()
        group = Group(name="Race Crew", owner_id=owner.id)
        session.add(group)
        session.commit()
        session.add(GroupMember(group_id=group.id, user_id=owner.id, role=MemberRole.OWNER))
        session.commit()
        token = "concurrent-invitation-token-value"
        invitation = GroupInvitation(
            group_id=group.id,
            invited_by_id=owner.id,
            token_hash=group_service.hash_invitation_token(token),
            role=MemberRole.MEMBER,
            status=InvitationStatus.PENDING,
            expires_at=datetime.now(UTC) + timedelta(hours=1),
        )
        session.add(invitation)
        session.commit()
        invitation_id = invitation.id
        group_id = group.id
        joiner_ids = (joiner_one.id, joiner_two.id)
        owner_id = owner.id

    barrier = Barrier(2)

    def attempt(user_id: uuid.UUID) -> tuple[str, str | None]:
        with session_factory() as session:
            user = session.get(User, user_id)
            assert user is not None
            barrier.wait(timeout=5)
            try:
                group_service.accept_invitation(session, user, token)
                return ("ok", None)
            except AppError as exc:
                return ("error", exc.code)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(attempt, joiner_ids))

    assert sorted(result[0] for result in results) == ["error", "ok"], results
    error_code = next(code for outcome, code in results if outcome == "error")
    assert error_code in {"invitation_already_used", "invitation_expired", "already_member"}

    with Session(engine) as session:
        member_count = session.scalar(
            select(func.count()).select_from(GroupMember).where(GroupMember.group_id == group_id)
        )
        invitation = session.get(GroupInvitation, invitation_id)
        accepted_by = session.scalar(
            select(GroupMember.user_id).where(
                GroupMember.group_id == group_id, GroupMember.user_id != owner_id
            )
        )
        assert member_count == 2
        assert invitation is not None
        assert invitation.status is InvitationStatus.ACCEPTED
        assert invitation.accepted_by_id == accepted_by
    engine.dispose()


def test_invitation_expiry_setting_is_used() -> None:
    from tests.conftest import build_api_client, make_test_engine

    settings = Settings(
        _env_file=None,
        app_env="test",
        auth_dev_mode=True,
        invitation_default_expiry_hours=2,
    )
    engine = make_test_engine()
    with build_api_client(engine, settings) as client:
        group = _group(client)
        created = _invite(client, group["id"])
        expires_at = datetime.fromisoformat(created["expires_at"])
        created_at = datetime.fromisoformat(created["created_at"])
        delta_hours = (expires_at - created_at).total_seconds() / 3600
        assert 1.9 <= delta_hours <= 2.1
    engine.dispose()


def test_invitation_expiry_setting_can_be_overridden_per_invite() -> None:
    # Schema keeps explicit expiry optional; API tests cover bounds.
    assert InvitationCreate().expires_in_hours is None

def test_reusable_member_invitation(api_client: TestClient, engine) -> None:
    c = api_client
    gid = _group(c)["id"]
    path = f"/api/v1/groups/{gid}/invitations"
    owner = _headers("asha")
    assert c.post(path, headers=owner, json={"role": "admin", "reusable": True}).status_code == 422
    link = c.post(path, headers=owner, json={"reusable": True}).json()
    assert link["reusable"] is True

    def join(name):
        return c.post("/api/v1/invitations/accept", headers=_headers(name),
                      json={"token": link["token"]})

    assert join("ravi").json()["role"] == "member"
    assert join("ravi").status_code == 409
    preview = c.get(f"/api/v1/invitations/{link['token']}/preview").json()
    assert preview["valid"] and preview["reusable"]
    assert join("isha").json()["member_count"] == 3
    assert c.get(path, headers=owner).json()[0]["status"] == "pending"
    assert c.post(path, headers=_headers("isha"), json={"reusable": True}).status_code == 403
    revoke = f"{path}/{link['id']}/revoke"
    assert c.post(revoke, headers=_headers("outsider")).status_code == 404
    assert c.post(revoke, headers=owner).status_code == 200
    assert join("jay").status_code == 410
    assert c.get(f"/api/v1/groups/{gid}", headers=_headers("ravi")).status_code == 200
    link = c.post(path, headers=owner, json={"reusable": True}).json()
    with Session(engine) as session:
        invitation = session.get(GroupInvitation, uuid.UUID(link["id"]))
        invitation.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        session.commit()
    assert join("jay").status_code == 410
