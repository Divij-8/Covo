"""Geoapify contract tests without external requests or credentials."""

import httpx
import pytest

from app.core.config import Settings
from app.modules.places.providers import (
    GeoapifyProvider,
    Guide,
    PlacesProviderError,
    create_places_provider,
    get_places_provider,
)
from tests.conftest import build_api_client


def _feature(pid, name, coords):
    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": coords},
        "properties": {
            "place_id": pid,
            "name": name,
            "city": "Hyderabad",
            "suburb": "Banjara Hills",
            "categories": ["catering", "catering.cafe"],
            "formatted": name + ", Hyderabad",
        },
    }


def test_geoapify_default_and_guide_fallback():
    empty = Settings(_env_file=None, geoapify_api_key="   ", ola_maps_api_key="unused")
    assert isinstance(get_places_provider(empty), Guide)
    assert not empty.live_places_enabled
    active = Settings(_env_file=None, geoapify_api_key="test-key")
    assert active.live_places_enabled
    assert isinstance(create_places_provider(active), GeoapifyProvider)


def test_search_lookup_and_group_save(engine, dev_settings, caplog):
    calls = []

    def handler(request):
        assert request.url.host == "api.geoapify.com"
        assert request.url.params["apiKey"] == "test-geoapify-key"
        calls.append((request.url.path, request.url.params))
        item = _feature("geo-1", "Chai House", [78.44, 17.41])
        if request.url.params.get("text") == "Banjara Hills":
            item = _feature("geo-area", "Banjara Hills", [78.43, 17.42])
        return httpx.Response(200, json={"type": "FeatureCollection", "features": [item, item, {}]})

    settings = dev_settings.model_copy(update={"geoapify_api_key": "test-geoapify-key"})
    provider = GeoapifyProvider(
        api_key=settings.geoapify_api_key, transport=httpx.MockTransport(handler)
    )
    auth = {"X-Dev-Auth-Subject": "owner"}
    with build_api_client(engine, settings, places_provider=provider) as c:
        assert c.get("/api/v1/places/guide", headers=auth).json()["autocomplete_enabled"]
        assert not calls

        def search(params):
            r = c.get("/api/v1/places/search", params=params, headers=auth)
            assert r.status_code == 200 and "test-geoapify-key" not in r.text
            [item] = r.json()["results"]
            assert (item["latitude"], item["longitude"]) == (17.41, 78.44)
            assert item["category"] == "cafes" and item["attribution"]["text"] == "Geoapify"
            return item

        search({"q": "cha", "autocomplete": "true"})
        assert calls[-1][0] == "/v1/geocode/autocomplete"
        assert calls[-1][1]["bias"] == "proximity:78.4867,17.385"
        search({"q": "Chai House"})
        assert calls[-1][0] == "/v1/geocode/search"
        assert calls[-1][1]["text"] == "Chai House, Hyderabad"
        search({"category": "cafes", "location": "Banjara Hills", "radius_m": 2000})
        assert calls[-1][0] == "/v2/places"
        assert calls[-1][1]["filter"] == "circle:78.43,17.42,2000"
        assert calls[-1][1]["categories"] == "catering.cafe"
        pair = {"provider": "geoapify", "provider_place_id": "geo-1"}
        detail = c.get("/api/v1/places/lookup", params=pair, headers=auth)
        assert detail.json()["provider_data"]["name"] == "Chai House"
        assert calls[-1][0] == "/v2/place-details" and calls[-1][1]["id"] == "geo-1"
        group = c.post("/api/v1/groups", json={"name": "Crew"}, headers=auth).json()
        path = f"/api/v1/groups/{group['id']}/places"
        saved = c.post(path, json=pair, headers=auth)
        assert saved.status_code == 201
        assert c.post(path, json=pair, headers=auth).status_code == 409
        assert c.get(path, headers={"X-Dev-Auth-Subject": "outsider"}).status_code == 404
        assert search({"q": "cafes"})["place_id"] == saved.json()["place_id"]
    assert "test-geoapify-key" not in caplog.text


@pytest.mark.parametrize("status,expected", [(403, 502), (429, 503), (200, 502), (404, 404)])
def test_errors_do_not_disclose_credentials(status, expected):
    provider = GeoapifyProvider(
        api_key="secret-test-key",
        transport=httpx.MockTransport(
            lambda r: httpx.Response(status, json={"message": str(r.url)})
        ),
    )
    with pytest.raises(PlacesProviderError) as error:
        provider.details("missing")
    assert error.value.status_code == expected
    assert "secret-test-key" not in str(error.value)


def test_nearby_is_private_and_centered_on_requested_position(engine, dev_settings):
    calls = []

    def handler(request):
        calls.append(request.url.params)
        return httpx.Response(200, json={"features": [_feature("chai", "Chai", [78.4, 17.4])]})

    provider = GeoapifyProvider(api_key="test", transport=httpx.MockTransport(handler))
    path = "/api/v1/places/nearby"
    body = {"lat": 17.40123, "lng": 78.45678, "mood": "eat"}
    auth = {"X-Dev-Auth-Subject": "owner"}
    locked = dev_settings.model_copy(update={"auth_dev_mode": False})
    with build_api_client(engine, locked, places_provider=provider) as c:
        assert c.post(path, json=body).status_code == 401
    with build_api_client(engine, dev_settings, places_provider=provider) as c:
        assert c.post(path, json={**body, "lat": 92}, headers=auth).status_code == 422
        assert not calls
        r = c.post(path, json=body, headers=auth)
        assert r.headers["cache-control"] == "no-store, private"
        assert r.json()["results"][0]["category"] == "cafes"
        assert calls[0]["filter"] == "circle:78.457,17.401,5000"
        assert "catering.cafe" in calls[0]["categories"]
        assert "leisure.park" not in calls[0]["categories"]
        r = c.post(path, json={"lat": 17.36, "lng": 78.47, "mood": "explore"}, headers=auth)
        assert r.status_code == 200
        assert calls[1]["bias"] == "proximity:78.47,17.36"
        assert "leisure.park" in calls[1]["categories"]
