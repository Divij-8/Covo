"""Group and membership authorization tests."""

import uuid

from fastapi.testclient import TestClient


def _headers(subject: str) -> dict[str, str]:
    return {"X-Dev-Auth-Subject": subject}


def _create_group(client: TestClient, subject: str, name: str = "Hyderabad Crew") -> dict:
    response = client.post(
        "/api/v1/groups",
        json={"name": name, "description": "Weekend plans"},
        headers=_headers(subject),
    )
    assert response.status_code == 201, response.text
    return response.json()


def _invite_and_join(client: TestClient, owner: str, group_id: str, joiner: str) -> dict:
    created = client.post(
        f"/api/v1/groups/{group_id}/invitations",
        json={},
        headers=_headers(owner),
    )
    assert created.status_code == 201, created.text
    accepted = client.post(
        "/api/v1/invitations/accept",
        json={"token": created.json()["token"]},
        headers=_headers(joiner),
    )
    assert accepted.status_code == 200, accepted.text
    return accepted.json()


def test_group_creation_makes_creator_owner(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    me = api_client.get("/api/v1/me", headers=_headers("asha")).json()

    assert group["name"] == "Hyderabad Crew"
    assert group["description"] == "Weekend plans"
    assert group["is_private"] is True
    assert group["owner_id"] == me["id"]
    assert group["role"] == "owner"
    assert group["member_count"] == 1

    members = api_client.get(
        f"/api/v1/groups/{group['id']}/members", headers=_headers("asha")
    )
    assert members.status_code == 200
    assert len(members.json()) == 1
    assert members.json()[0]["role"] == "owner"
    assert members.json()[0]["user_id"] == me["id"]


def test_group_creation_validates_name(api_client: TestClient) -> None:
    blank = api_client.post("/api/v1/groups", json={"name": "   "}, headers=_headers("a"))
    assert blank.status_code == 422
    too_long = api_client.post(
        "/api/v1/groups", json={"name": "x" * 81}, headers=_headers("a")
    )
    assert too_long.status_code == 422


def test_list_groups_only_returns_memberships(api_client: TestClient) -> None:
    first = _create_group(api_client, "asha", "Asha's Crew")
    second = _create_group(api_client, "ravi", "Ravi's Crew")

    asha_groups = api_client.get("/api/v1/groups", headers=_headers("asha")).json()
    ravi_groups = api_client.get("/api/v1/groups", headers=_headers("ravi")).json()
    assert [g["id"] for g in asha_groups] == [first["id"]]
    assert [g["id"] for g in ravi_groups] == [second["id"]]


def test_user_can_belong_to_multiple_groups_and_roles_are_per_group(
    api_client: TestClient,
) -> None:
    own = _create_group(api_client, "asha", "Own group")
    joined = _create_group(api_client, "ravi", "Ravi group")
    _invite_and_join(api_client, "ravi", joined["id"], "asha")

    groups = api_client.get("/api/v1/groups", headers=_headers("asha")).json()
    by_id = {g["id"]: g for g in groups}
    assert by_id[own["id"]]["role"] == "owner"
    assert by_id[joined["id"]]["role"] == "member"
    assert by_id[joined["id"]]["member_count"] == 2


def test_non_member_cannot_access_group_resources(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    gid = group["id"]

    assert api_client.get(f"/api/v1/groups/{gid}", headers=_headers("mallory")).status_code == 404
    assert (
        api_client.get(f"/api/v1/groups/{gid}/members", headers=_headers("mallory")).status_code
        == 404
    )
    assert (
        api_client.patch(
            f"/api/v1/groups/{gid}", json={"name": "Hacked"}, headers=_headers("mallory")
        ).status_code
        == 404
    )
    assert (
        api_client.delete(
            f"/api/v1/groups/{gid}/members/{group['owner_id']}", headers=_headers("mallory")
        ).status_code
        == 404
    )
    assert (
        api_client.post(
            f"/api/v1/groups/{gid}/invitations", json={}, headers=_headers("mallory")
        ).status_code
        == 404
    )
    assert (
        api_client.get(
            f"/api/v1/groups/{gid}/invitations", headers=_headers("mallory")
        ).status_code
        == 404
    )
    # Owner's data is unchanged.
    assert (
        api_client.get(f"/api/v1/groups/{gid}", headers=_headers("asha")).json()["name"]
        == "Hyderabad Crew"
    )


def test_member_can_read_but_not_update_group(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    _invite_and_join(api_client, "asha", group["id"], "ravi")

    detail = api_client.get(f"/api/v1/groups/{group['id']}", headers=_headers("ravi"))
    assert detail.status_code == 200
    assert detail.json()["role"] == "member"

    update = api_client.patch(
        f"/api/v1/groups/{group['id']}",
        json={"name": "Ravi's rules"},
        headers=_headers("ravi"),
    )
    assert update.status_code == 403
    assert update.json()["error"]["code"] == "forbidden"


def test_owner_and_admin_can_update_group(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    gid = group["id"]
    invited = api_client.post(
        f"/api/v1/groups/{gid}/invitations", json={"role": "admin"}, headers=_headers("asha")
    )
    api_client.post(
        "/api/v1/invitations/accept",
        json={"token": invited.json()["token"]},
        headers=_headers("ravi"),
    )

    by_admin = api_client.patch(
        f"/api/v1/groups/{gid}",
        json={"name": "New name", "description": "New description"},
        headers=_headers("ravi"),
    )
    assert by_admin.status_code == 200
    assert by_admin.json()["name"] == "New name"
    assert by_admin.json()["description"] == "New description"

    by_owner = api_client.patch(
        f"/api/v1/groups/{gid}", json={"description": ""}, headers=_headers("asha")
    )
    assert by_owner.status_code == 200
    assert by_owner.json()["description"] is None
    assert by_owner.json()["name"] == "New name"


def test_member_can_leave_group(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    _invite_and_join(api_client, "asha", group["id"], "ravi")

    left = api_client.post(f"/api/v1/groups/{group['id']}/leave", headers=_headers("ravi"))
    assert left.status_code == 204
    assert (
        api_client.get(f"/api/v1/groups/{group['id']}", headers=_headers("ravi")).status_code
        == 404
    )
    members = api_client.get(
        f"/api/v1/groups/{group['id']}/members", headers=_headers("asha")
    ).json()
    assert len(members) == 1


def test_owner_cannot_leave_without_transfer(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    response = api_client.post(f"/api/v1/groups/{group['id']}/leave", headers=_headers("asha"))
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "owner_cannot_leave"


def test_non_member_cannot_leave(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    response = api_client.post(f"/api/v1/groups/{group['id']}/leave", headers=_headers("mallory"))
    assert response.status_code == 404


def test_owner_can_transfer_ownership_only_to_member(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    gid = group["id"]
    _invite_and_join(api_client, "asha", gid, "ravi")
    ravi = api_client.get("/api/v1/me", headers=_headers("ravi")).json()
    asha = api_client.get("/api/v1/me", headers=_headers("asha")).json()
    outsider = api_client.get("/api/v1/me", headers=_headers("mallory")).json()

    not_member = api_client.post(
        f"/api/v1/groups/{gid}/transfer-ownership",
        json={"user_id": outsider["id"]},
        headers=_headers("asha"),
    )
    assert not_member.status_code == 404

    to_self = api_client.post(
        f"/api/v1/groups/{gid}/transfer-ownership",
        json={"user_id": asha["id"]},
        headers=_headers("asha"),
    )
    assert to_self.status_code == 409

    not_owner = api_client.post(
        f"/api/v1/groups/{gid}/transfer-ownership",
        json={"user_id": asha["id"]},
        headers=_headers("ravi"),
    )
    assert not_owner.status_code == 403

    transferred = api_client.post(
        f"/api/v1/groups/{gid}/transfer-ownership",
        json={"user_id": ravi["id"]},
        headers=_headers("asha"),
    )
    assert transferred.status_code == 200
    assert transferred.json()["owner_id"] == ravi["id"]
    assert transferred.json()["role"] == "admin"

    members = {
        m["user_id"]: m["role"]
        for m in api_client.get(f"/api/v1/groups/{gid}/members", headers=_headers("asha")).json()
    }
    assert members[ravi["id"]] == "owner"
    assert members[asha["id"]] == "admin"

    # Old owner can no longer transfer ownership.
    forbidden = api_client.post(
        f"/api/v1/groups/{gid}/transfer-ownership",
        json={"user_id": asha["id"]},
        headers=_headers("asha"),
    )
    assert forbidden.status_code == 403


def test_member_removal_permissions(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    gid = group["id"]
    _invite_and_join(api_client, "asha", gid, "ravi")
    _invite_and_join(api_client, "asha", gid, "meera")
    admin_invite = api_client.post(
        f"/api/v1/groups/{gid}/invitations", json={"role": "admin"}, headers=_headers("asha")
    )
    api_client.post(
        "/api/v1/invitations/accept",
        json={"token": admin_invite.json()["token"]},
        headers=_headers("kiran"),
    )
    users = {
        name: api_client.get("/api/v1/me", headers=_headers(name)).json()["id"]
        for name in ("asha", "ravi", "meera", "kiran")
    }

    # Plain member cannot remove anyone.
    denied = api_client.delete(
        f"/api/v1/groups/{gid}/members/{users['meera']}", headers=_headers("ravi")
    )
    assert denied.status_code == 403

    # Admin cannot remove the owner.
    assert (
        api_client.delete(
            f"/api/v1/groups/{gid}/members/{users['asha']}", headers=_headers("kiran")
        ).status_code
        == 409
    )
    # Admin can remove a plain member.
    assert (
        api_client.delete(
            f"/api/v1/groups/{gid}/members/{users['meera']}", headers=_headers("kiran")
        ).status_code
        == 204
    )
    assert (
        api_client.get(f"/api/v1/groups/{gid}", headers=_headers("meera")).status_code == 404
    )

    # Create a second admin to test admin-vs-admin protection.
    second_admin = api_client.post(
        f"/api/v1/groups/{gid}/invitations", json={"role": "admin"}, headers=_headers("asha")
    )
    api_client.post(
        "/api/v1/invitations/accept",
        json={"token": second_admin.json()["token"]},
        headers=_headers("zoya"),
    )
    zoya = api_client.get("/api/v1/me", headers=_headers("zoya")).json()["id"]
    assert (
        api_client.delete(
            f"/api/v1/groups/{gid}/members/{zoya}", headers=_headers("kiran")
        ).status_code
        == 403
    )

    # Owner can remove an admin.
    assert (
        api_client.delete(
            f"/api/v1/groups/{gid}/members/{zoya}", headers=_headers("asha")
        ).status_code
        == 204
    )

    # Managers cannot remove themselves through this endpoint.
    self_remove = api_client.delete(
        f"/api/v1/groups/{gid}/members/{users['kiran']}", headers=_headers("kiran")
    )
    assert self_remove.status_code == 409
    assert self_remove.json()["error"]["code"] == "cannot_remove_self"


def test_manager_cannot_remove_self_through_member_endpoint(api_client: TestClient) -> None:
    group = _create_group(api_client, "asha")
    gid = group["id"]
    owner = api_client.get("/api/v1/me", headers=_headers("asha")).json()
    response = api_client.delete(
        f"/api/v1/groups/{gid}/members/{owner['id']}", headers=_headers("asha")
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "cannot_remove_self"


def test_unknown_group_returns_not_found(api_client: TestClient) -> None:
    missing = uuid.uuid4()
    response = api_client.get(f"/api/v1/groups/{missing}", headers=_headers("asha"))
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "group_not_found"
