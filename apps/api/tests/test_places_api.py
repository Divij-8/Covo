"""Places API tests using the fixture provider (no live provider calls)."""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.places.models import Place, PlaceProviderData
from app.modules.places.providers.fixture import FixturePlacesProvider
from tests.conftest import build_api_client


def _headers(subject: str) -> dict[str, str]:
    return {"X-Dev-Auth-Subject": subject}


def _create_group(client: TestClient, subject: str, name: str = "Hyderabad Crew") -> dict:
    response = client.post(
        "/api/v1/groups", json={"name": name}, headers=_headers(subject)
    )
    assert response.status_code == 201, response.text
    return response.json()


def _invite_and_join(client: TestClient, owner: str, group_id: str, joiner: str) -> None:
    created = client.post(
        f"/api/v1/groups/{group_id}/invitations", json={}, headers=_headers(owner)
    )
    assert created.status_code == 201, created.text
    accepted = client.post(
        "/api/v1/invitations/accept",
        json={"token": created.json()["token"]},
        headers=_headers(joiner),
    )
    assert accepted.status_code == 200, accepted.text


@pytest.fixture
def places_client(engine, dev_settings) -> Generator[TestClient, None, None]:
    with build_api_client(
        engine, dev_settings, places_provider=FixturePlacesProvider()
    ) as client:
        yield client


def test_places_require_authentication(engine, dev_settings) -> None:
    strict = dev_settings.model_copy(update={"auth_dev_mode": False})
    with build_api_client(
        engine, strict, places_provider=FixturePlacesProvider()
    ) as client:
        assert client.get("/api/v1/places/search?q=cafe").status_code == 401
        assert client.get("/api/v1/groups/x/places").status_code == 401


def test_search_returns_normalized_fixture_results(places_client: TestClient) -> None:
    response = places_client.get(
        "/api/v1/places/search?q=cafe&category=cafes", headers=_headers("asha")
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["provider"] == "fixture"
    assert body["is_fixture"] is True
    assert body["attribution"]["text"] == "Covo development fixtures"
    assert body["count"] >= 1
    first = body["results"][0]
    assert first["category"] == "cafes"
    assert first["name"].endswith("(Fixture)")
    assert first["place_id"] is None
    assert first["provider_place_id"].startswith("fixture-")
    assert first["is_fixture"] is True
    assert first["photo_ref"] is not None

    # Category-only search works and returns only that category.
    by_category = places_client.get(
        "/api/v1/places/search?category=viewpoints", headers=_headers("asha")
    )
    assert by_category.status_code == 200
    assert {item["category"] for item in by_category.json()["results"]} == {"viewpoints"}


def test_search_validates_query_and_category(places_client: TestClient) -> None:
    empty = places_client.get("/api/v1/places/search", headers=_headers("asha"))
    assert empty.status_code == 422
    assert empty.json()["error"]["code"] == "validation_error"

    bad_category = places_client.get(
        "/api/v1/places/search?category=nightlife", headers=_headers("asha")
    )
    assert bad_category.status_code == 422


def test_lookup_returns_live_provider_view(places_client: TestClient) -> None:
    response = places_client.get(
        "/api/v1/places/lookup",
        params={"provider": "fixture", "provider_place_id": "fixture-cafe-1"},
        headers=_headers("asha"),
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["persisted"] is False
    assert body["place_id"] is None
    assert body["category"] == "cafes"
    assert body["provider_data"]["stored"] is False
    assert body["provider_data"]["name"] == "Sample Corner Cafe (Fixture)"

    wrong_provider = places_client.get(
        "/api/v1/places/lookup",
        params={"provider": "ola_maps", "provider_place_id": "fixture-cafe-1"},
        headers=_headers("asha"),
    )
    assert wrong_provider.status_code == 422
    assert wrong_provider.json()["error"]["code"] == "provider_mismatch"

    missing = places_client.get(
        "/api/v1/places/lookup",
        params={"provider": "fixture", "provider_place_id": "does-not-exist"},
        headers=_headers("asha"),
    )
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "place_not_found"


def test_save_creates_covo_place_and_snapshot_then_rejects_duplicate(
    places_client: TestClient,
) -> None:
    group = _create_group(places_client, "asha")
    gid = group["id"]

    saved = places_client.post(
        f"/api/v1/groups/{gid}/places",
        json={"provider": "fixture", "provider_place_id": "fixture-cafe-1"},
        headers=_headers("asha"),
    )
    assert saved.status_code == 201, saved.text
    body = saved.json()
    place_id = body["place_id"]
    assert body["category"] == "cafes"
    assert body["group_id"] == gid
    assert body["provider_data"]["stored"] is True
    assert body["provider_data"]["provider"] == "fixture"
    assert body["provider_data"]["fetched_at"] is not None

    # Search now links the canonical Covo place id.
    search = places_client.get(
        "/api/v1/places/search?q=corner", headers=_headers("asha")
    ).json()
    assert search["results"][0]["place_id"] == place_id

    duplicate = places_client.post(
        f"/api/v1/groups/{gid}/places",
        json={"place_id": place_id},
        headers=_headers("asha"),
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "place_already_saved"
    assert duplicate.json()["error"]["details"]["place_id"] == place_id

    # Saving again by provider id also resolves to the same canonical place.
    duplicate_by_provider = places_client.post(
        f"/api/v1/groups/{gid}/places",
        json={"provider": "fixture", "provider_place_id": "fixture-cafe-1"},
        headers=_headers("asha"),
    )
    assert duplicate_by_provider.status_code == 409

    detail = places_client.get(f"/api/v1/places/{place_id}", headers=_headers("asha"))
    assert detail.status_code == 200
    assert detail.json()["category"] == "cafes"
    assert detail.json()["provider_data"]["name"] == "Sample Corner Cafe (Fixture)"

    listed = places_client.get(f"/api/v1/groups/{gid}/places", headers=_headers("asha"))
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["place_id"] == place_id


def test_group_saved_places_are_shared_but_isolated(places_client: TestClient) -> None:
    asha_group = _create_group(places_client, "asha", "Asha Crew")
    ravi_group = _create_group(places_client, "ravi", "Ravi Crew")
    _invite_and_join(places_client, "asha", asha_group["id"], "ravi")

    saved = places_client.post(
        f"/api/v1/groups/{asha_group['id']}/places",
        json={"provider": "fixture", "provider_place_id": "fixture-food-1"},
        headers=_headers("ravi"),
    )
    assert saved.status_code == 201

    # Another member of the same group sees the saved place.
    asha_view = places_client.get(
        f"/api/v1/groups/{asha_group['id']}/places", headers=_headers("asha")
    )
    assert asha_view.status_code == 200
    assert len(asha_view.json()) == 1
    assert asha_view.json()[0]["provider_data"]["name"] == "Sample Biryani House (Fixture)"

    # The other group sees nothing.
    ravi_view = places_client.get(
        f"/api/v1/groups/{ravi_group['id']}/places", headers=_headers("ravi")
    )
    assert ravi_view.status_code == 200
    assert ravi_view.json() == []

    # Non-members cannot list, save or remove.
    outsider_list = places_client.get(
        f"/api/v1/groups/{asha_group['id']}/places", headers=_headers("mallory")
    )
    assert outsider_list.status_code == 404
    outsider_save = places_client.post(
        f"/api/v1/groups/{asha_group['id']}/places",
        json={"provider": "fixture", "provider_place_id": "fixture-food-2"},
        headers=_headers("mallory"),
    )
    assert outsider_save.status_code == 404
    outsider_delete = places_client.delete(
        f"/api/v1/groups/{asha_group['id']}/places/{saved.json()['place_id']}",
        headers=_headers("mallory"),
    )
    assert outsider_delete.status_code == 404

    # Same canonical place can be saved in another group independently.
    second = places_client.post(
        f"/api/v1/groups/{ravi_group['id']}/places",
        json={"place_id": saved.json()["place_id"]},
        headers=_headers("ravi"),
    )
    assert second.status_code == 201


def test_remove_saved_place_allows_save_again(places_client: TestClient) -> None:
    group = _create_group(places_client, "asha")
    gid = group["id"]
    saved = places_client.post(
        f"/api/v1/groups/{gid}/places",
        json={"provider": "fixture", "provider_place_id": "fixture-view-1"},
        headers=_headers("asha"),
    )
    place_id = saved.json()["place_id"]

    removed = places_client.delete(
        f"/api/v1/groups/{gid}/places/{place_id}", headers=_headers("asha")
    )
    assert removed.status_code == 204
    assert (
        places_client.delete(
            f"/api/v1/groups/{gid}/places/{place_id}", headers=_headers("asha")
        ).status_code
        == 404
    )
    again = places_client.post(
        f"/api/v1/groups/{gid}/places",
        json={"provider": "fixture", "provider_place_id": "fixture-view-1"},
        headers=_headers("asha"),
    )
    assert again.status_code == 201
    assert again.json()["place_id"] == place_id


def test_provider_data_can_be_refreshed_and_removed_without_losing_saves(
    places_client: TestClient, engine
) -> None:
    group = _create_group(places_client, "asha")
    gid = group["id"]
    saved = places_client.post(
        f"/api/v1/groups/{gid}/places",
        json={"provider": "fixture", "provider_place_id": "fixture-food-2"},
        headers=_headers("asha"),
    )
    assert saved.status_code == 201
    place_id = saved.json()["place_id"]

    # Non-member cannot refresh or remove provider data.
    assert (
        places_client.post(
            f"/api/v1/places/{place_id}/refresh", headers=_headers("mallory")
        ).status_code
        == 404
    )
    assert (
        places_client.delete(
            f"/api/v1/places/{place_id}/provider-data", headers=_headers("mallory")
        ).status_code
        == 404
    )

    refreshed = places_client.post(
        f"/api/v1/places/{place_id}/refresh", headers=_headers("asha")
    )
    assert refreshed.status_code == 200, refreshed.text
    assert refreshed.json()["provider_data"]["stored"] is True

    removed = places_client.delete(
        f"/api/v1/places/{place_id}/provider-data", headers=_headers("asha")
    )
    assert removed.status_code == 204

    # Saved link and Covo category remain; provider details are gone.
    listed = places_client.get(f"/api/v1/groups/{gid}/places", headers=_headers("asha"))
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["place_id"] == place_id
    assert listed.json()[0]["category"] == "food"
    assert listed.json()[0]["provider_data"] is None

    detail = places_client.get(f"/api/v1/places/{place_id}", headers=_headers("asha"))
    assert detail.status_code == 200
    assert detail.json()["provider_data"] is None

    with Session(engine) as check:
        assert check.get(Place, __import__("uuid").UUID(place_id)) is not None
        assert (
            check.scalars(
                select(PlaceProviderData).where(PlaceProviderData.place_id == __import__("uuid").UUID(place_id))
            ).all()
            == []
        )


def test_fixture_photos_are_served_and_unknown_refs_rejected(
    places_client: TestClient,
) -> None:
    photo = places_client.get(
        "/api/v1/places/photo",
        params={"provider": "fixture", "photo_ref": "fixture-photo-cafe"},
        headers=_headers("asha"),
    )
    assert photo.status_code == 200
    assert photo.headers["content-type"].startswith("image/svg+xml")
    assert photo.headers["cache-control"].startswith("no-store")
    assert b"Covo fixture image" in photo.content

    missing = places_client.get(
        "/api/v1/places/photo",
        params={"provider": "fixture", "photo_ref": "unknown"},
        headers=_headers("asha"),
    )
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "place_photo_unavailable"

    empty = places_client.get(
        "/api/v1/places/photo",
        params={"provider": "fixture", "photo_ref": ""},
        headers=_headers("asha"),
    )
    assert empty.status_code == 422


def test_private_collections(places_client: TestClient, engine) -> None:
    with engine.connect() as conn:
        conn.exec_driver_sql("PRAGMA foreign_keys=ON")
    client = places_client
    owner, friend = _headers("asha"), _headers("dev")
    group = _create_group(client, "asha")["id"]
    other = _create_group(client, "asha")["id"]
    base = f"/api/v1/groups/{group}"
    url = base + "/collections"
    alternate = f"/api/v1/groups/{other}/collections"
    assert client.get(url, headers=friend).status_code == 404
    _invite_and_join(client, "asha", group, "dev")
    assert client.post(url, headers=owner, json={"name": "  "}).status_code == 422
    name = {"name": "Sunday coffee"}
    result = client.post(url, headers=friend, json=name)
    assert result.status_code == 201
    cid = result.json()["id"]
    assert client.post(url, headers=owner, json={"name": " sunday  COFFEE "}).status_code == 409
    assert client.delete(f"{alternate}/{cid}", headers=owner).status_code == 404
    second = client.post(alternate, headers=owner, json=name).json()["id"]
    pid = client.post(base + "/places", headers=owner, json={
        "provider": "fixture", "provider_place_id": "fixture-cafe-1"
    }).json()["place_id"]
    assert client.post(f"{alternate}/{second}/places/{pid}", headers=owner).status_code == 404
    path = f"{url}/{cid}"
    link = f"{path}/places/{pid}"
    for _ in range(2):
        assert client.post(link, headers=friend).status_code == 204
    assert client.patch(path, headers=owner, json={"name": "Brunch"}).status_code == 204
    assert client.get(url, headers=friend).json() == [
        {"id": cid, "name": "Brunch", "place_ids": [pid]}
    ]
    assert client.delete(link, headers=friend).status_code == 204
    assert client.get(url, headers=owner).json()[0]["place_ids"] == []
    assert client.post(link, headers=friend).status_code == 204
    assert client.delete(f"{base}/places/{pid}", headers=owner).status_code == 204
    assert client.get(url, headers=owner).json()[0]["place_ids"] == []
    assert client.post(base + "/places", headers=owner, json={"place_id": pid}).status_code == 201
    assert client.post(link, headers=owner).status_code == 204
    assert client.delete(path, headers=friend).status_code == 204
    assert client.get(url, headers=owner).json() == []
    assert client.get(base + "/places", headers=owner).json()[0]["place_id"] == pid


def test_live_suggestions_require_auth_and_never_store_predictions(engine, dev_settings):
    import httpx
    from app.modules.places.providers.ola_maps import OlaMapsProvider

    calls = []

    def handler(request):
        calls.append(request.url.path)
        return httpx.Response(200, json={"status": "ok", "predictions": [{
            "place_id": "ola-platform:123", "description": "Lake, Hyderabad",
            "structured_formatting": {"main_text": "Lake", "secondary_text": "Hyderabad"},
        }]})

    settings = dev_settings.model_copy(update={"places_provider": "ola_maps", "ola_maps_api_key": "private-test-key"})
    provider = OlaMapsProvider(api_key=settings.ola_maps_api_key, transport=httpx.MockTransport(handler))
    url = "/api/v1/places/search?autocomplete=true&q="
    strict = settings.model_copy(update={"auth_dev_mode": False})
    with build_api_client(engine, strict, places_provider=provider) as client:
        assert client.get(url + "lak").status_code == 401
    with build_api_client(engine, settings, places_provider=provider) as client:
        headers = _headers("asha")
        assert client.get(url + "la", headers=headers).status_code == 422
        guide = client.get("/api/v1/places/guide", headers=headers)
        assert guide.json()["autocomplete_enabled"]
        response = client.get(url + "lak", headers=headers)
        assert response.json()["results"][0]["name"] == "Lake"
        assert "private-test-key" not in response.text + guide.text
    assert calls == ["/places/v1/autocomplete"]
    with Session(engine) as db:
        assert db.scalar(select(PlaceProviderData)) is None
