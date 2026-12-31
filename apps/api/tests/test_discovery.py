from datetime import date, timedelta

import httpx

from app.modules.places.providers import google, wikipedia
from tests.conftest import build_api_client
from tests.test_places_api import _create_group, _headers

OWNER = _headers("mira")
GOOGLE = "/api/v1/places/google?provider=guide&provider_place_id=cafe"


def test_google_lookup(engine, dev_settings, monkeypatch):
    settings = dev_settings.model_copy(update={"google_places_api_key": "server-only"})
    candidate = {
        "displayName": {"text": "Roastery Coffee House"},
        "location": {"latitude": 17.415, "longitude": 78.437},
        "rating": 4.3,
        "userRatingCount": 1234,
        "photos": [
            {"name": "places/test/photos/abc", "authorAttributions": [{"displayName": "Jo"}]}
        ],
    }
    matches = [candidate]

    def respond(request):
        assert request.headers["X-Goog-Api-Key"] == "server-only"
        if request.method == "GET":
            assert request.url.path == "/v1/places/test/photos/abc/media"
            return httpx.Response(
                200, json={"photoUri": "https://lh3.googleusercontent.com/p/demo"}
            )
        assert str(request.url) == "https://places.googleapis.com/v1/places:searchText"
        assert "places.userRatingCount" in request.headers["X-Goog-FieldMask"]
        assert b"Roastery Coffee House" in request.content
        return httpx.Response(200, json={"places": matches})

    original = google.httpx.Client
    with build_api_client(engine, settings) as client:
        monkeypatch.setattr(
            google.httpx,
            "Client",
            lambda **kw: original(**(kw | {"transport": httpx.MockTransport(respond)})),
        )
        result = client.get(GOOGLE, headers=OWNER)
        assert "no-store" in result.headers["cache-control"]
        assert "server-only" not in result.text
        assert result.json()["rating"] == 4.3 and result.json()["count"] == 1234
        assert result.json()["photo"]["authors"][0]["displayName"] == "Jo"
        matches.append(candidate)
        assert client.get(GOOGLE, headers=OWNER).json() is None
        matches.pop()
        candidate["location"]["latitude"] = 17.55
        assert client.get(GOOGLE, headers=OWNER).json() is None
        candidate["location"]["latitude"] = 17.415
        candidate["displayName"]["text"] = "Other cafe"
        assert client.get(GOOGLE, headers=OWNER).json() is None


def test_google_disabled(engine, dev_settings):
    settings = dev_settings.model_copy(update={"google_places_api_key": None})
    with build_api_client(engine, settings) as client:
        assert client.get(GOOGLE, headers=OWNER).json() is None
    strict = settings.model_copy(update={"auth_dev_mode": False})
    with build_api_client(engine, strict) as client:
        assert client.get(GOOGLE).status_code == 401
        assert client.get("/api/v1/places/trending").status_code == 401


def test_trends(api_client, monkeypatch):
    days = {
        (date.today() - timedelta(days=i)).isoformat(): 20 if i <= 7 else 10 for i in range(1, 15)
    }
    assert wikipedia.growth(days) == 100
    days[date.today().isoformat()] = None
    assert wikipedia.growth(days) == 100
    days.pop((date.today() - timedelta(days=4)).isoformat())
    assert wikipedia.growth(days) is None
    place = wikipedia.ProviderPlace(
        provider="wikipedia",
        provider_place_id="123",
        name="Museum",
        category=wikipedia.Cat.ACTIVITIES,
        metadata={"weekly_growth": 100},
        photo_refs=("https://upload.wikimedia.org/wikipedia/commons/a/ab/demo.jpg",),
    )
    monkeypatch.setattr(wikipedia, "_places", lambda: {"123": place})
    route = "/api/v1/places/trending"
    result = api_client.get(route, headers=OWNER).json()["results"][0]
    assert result["weekly_growth"] == 100
    group = _create_group(api_client, "mira")
    url = "/api/v1/groups/" + group["id"] + "/places"
    saved = api_client.post(
        url, headers=OWNER, json={"provider": "wikipedia", "provider_place_id": "123"}
    ).json()
    assert saved["provider_data"]["photo_refs"][0] == result["photo_ref"]
    assert api_client.get(url, headers=_headers("other")).status_code == 404
    monkeypatch.setattr(wikipedia, "_places", dict)
    assert api_client.get(route, headers=OWNER).json()["results"] == []
    assert api_client.get(url, headers=OWNER).json()[0]["provider_data"]["name"] == "Museum"
