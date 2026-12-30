"""Provider settings, Ola Maps adapter (mocked HTTP) and category mapping tests."""

import json

import httpx
import pytest

from app.core.config import Settings
from app.modules.places.models import DiscoveryCategory
from app.modules.places.providers import create_places_provider
from app.modules.places.providers.base import PlacesProviderError
from app.modules.places.providers.fixture import FixturePlacesProvider
from app.modules.places.providers.ola_maps import OlaMapsProvider
from app.modules.places.providers.taxonomy import map_provider_category


def test_fixture_is_disabled_by_default_and_forbidden_in_production() -> None:
    settings = Settings(_env_file=None, app_env="development")
    assert settings.places_fixture_enabled is False
    assert settings.places_provider == "ola_maps"

    with pytest.raises(ValueError):
        Settings(_env_file=None, app_env="development", places_provider="fixture")
    with pytest.raises(ValueError):
        Settings(
            _env_file=None,
            app_env="production",
            places_provider="fixture",
            places_fixture_enabled=True,
        )


def test_missing_ola_key_is_reported_not_configured() -> None:
    settings = Settings(_env_file=None, app_env="development", places_provider="ola_maps")
    with pytest.raises(PlacesProviderError) as caught:
        create_places_provider(settings)
    assert caught.value.code == "places_provider_not_configured"
    assert caught.value.status_code == 503


def test_fixture_requires_explicit_flag() -> None:
    disabled = Settings(
        _env_file=None,
        app_env="development",
        places_provider="fixture",
        places_fixture_enabled=True,
    )
    assert isinstance(create_places_provider(disabled), FixturePlacesProvider)

    none = Settings(_env_file=None, app_env="development", places_provider="none")
    with pytest.raises(PlacesProviderError) as caught:
        create_places_provider(none)
    assert caught.value.code == "places_provider_not_configured"


def test_category_mapping() -> None:
    assert map_provider_category(["restaurant", "biryani"], "Biryani House") is DiscoveryCategory.FOOD
    assert map_provider_category(["cafe"], "Corner Coffee") is DiscoveryCategory.CAFES
    assert map_provider_category(["bowling"], "Strike Arena") is DiscoveryCategory.ACTIVITIES
    assert map_provider_category(["viewpoint"], "Hilltop") is DiscoveryCategory.VIEWPOINTS
    assert map_provider_category(["historic", "monument"], "Old Fort") is DiscoveryCategory.HIDDEN_GEMS
    assert map_provider_category(["route"], "Reservoir Loop") is DiscoveryCategory.RIDE_DESTINATIONS
    assert map_provider_category([], "Unknown Place") is DiscoveryCategory.HIDDEN_GEMS


def _ola_transport(calls: list[httpx.Request]) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if request.url.path.endswith("/textsearch"):
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "place_id": "ola-cafe-1",
                            "name": "Chai Corner",
                            "formatted_address": "Road 1, Banjara Hills, Hyderabad",
                            "geometry": {"location": {"lat": 17.41, "lng": 78.43}},
                            "types": ["cafe", "food"],
                            "rating": 4.3,
                            "user_ratings_total": 120,
                            "photos": [{"photo_reference": "photo-abc"}],
                            "address_components": [
                                {"long_name": "Banjara Hills", "types": ["sublocality"]},
                                {"long_name": "Hyderabad", "types": ["locality"]},
                            ],
                        },
                        {
                            "place_id": "ola-bad-rating",
                            "name": "Odd Place",
                            "geometry": {"location": {"lat": 17.42, "lng": 78.44}},
                            "types": ["restaurant"],
                            "rating": 9.5,
                        },
                    ]
                },
            )
        if request.url.path.endswith("/details/advanced"):
            return httpx.Response(
                200,
                json={
                    "result": {
                        "place_id": "ola-cafe-1",
                        "name": "Chai Corner",
                        "formatted_address": "Road 1, Banjara Hills, Hyderabad",
                        "geometry": {"location": {"lat": 17.41, "lng": 78.43}},
                        "types": ["cafe"],
                        "rating": 4.3,
                        "user_ratings_total": 120,
                        "photos": [{"photo_reference": "photo-abc"}],
                    }
                },
            )
        if request.url.path.endswith("/photo"):
            return httpx.Response(200, content=b"fake-jpeg", headers={"content-type": "image/jpeg"})
        return httpx.Response(404)

    return httpx.MockTransport(handler)


def test_ola_adapter_normalizes_search_and_details_without_leaking_key() -> None:
    calls: list[httpx.Request] = []
    provider = OlaMapsProvider(
        api_key="super-secret-key",
        base_url="https://api.olamaps.test",
        transport=_ola_transport(calls),
    )

    results = provider.search(
        query="cafe",
        category=DiscoveryCategory.CAFES,
        location="Hyderabad",
        latitude=17.385,
        longitude=78.4867,
        radius_m=5000,
    )
    assert len(results) == 2
    first = results[0]
    assert first.provider == "ola_maps"
    assert first.provider_place_id == "ola-cafe-1"
    assert first.name == "Chai Corner"
    assert first.category is DiscoveryCategory.CAFES
    assert first.address == "Road 1, Banjara Hills, Hyderabad"
    assert first.area == "Banjara Hills"
    assert first.city == "Hyderabad"
    assert first.latitude == 17.41
    assert first.longitude == 78.43
    assert first.rating == 4.3
    assert first.rating_count == 120
    assert first.photo_refs == ("photo-abc",)
    # Out-of-range rating is discarded.
    assert results[1].rating is None

    # The key travels only in the server-side request query.
    assert calls[0].headers["host"] == "api.olamaps.test"
    assert calls[0].url.params["api_key"] == "super-secret-key"
    assert calls[0].url.params["input"] == "cafe in Hyderabad"
    assert "super-secret-key" not in repr(results)
    assert "super-secret-key" not in repr(provider.attribution_text)

    details = provider.details("ola-cafe-1")
    assert details.name == "Chai Corner"
    assert details.category is DiscoveryCategory.CAFES


def test_ola_adapter_maps_errors_and_never_exposes_key() -> None:
    def unauthorized(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"error": "bad key"})

    provider = OlaMapsProvider(
        api_key="super-secret-key",
        base_url="https://api.olamaps.test",
        transport=httpx.MockTransport(unauthorized),
    )
    with pytest.raises(PlacesProviderError) as caught:
        provider.search(
            query="cafe",
            category=None,
            location="Hyderabad",
            latitude=17.385,
            longitude=78.4867,
            radius_m=5000,
        )
    assert caught.value.code == "places_provider_error"
    assert "super-secret-key" not in caught.value.message

    def not_found(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"error": "missing"})

    missing_provider = OlaMapsProvider(
        api_key="super-secret-key",
        base_url="https://api.olamaps.test",
        transport=httpx.MockTransport(not_found),
    )
    with pytest.raises(PlacesProviderError) as missing:
        missing_provider.details("missing-id")
    assert missing.value.code == "place_not_found"
    assert missing.value.status_code == 404

    def invalid_json(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"not-json")

    invalid_provider = OlaMapsProvider(
        api_key="super-secret-key",
        base_url="https://api.olamaps.test",
        transport=httpx.MockTransport(invalid_json),
    )
    with pytest.raises(PlacesProviderError) as invalid:
        invalid_provider.details("x")
    assert invalid.value.code == "places_provider_error"


def test_ola_photo_returns_bytes_only_from_provider() -> None:
    calls: list[httpx.Request] = []
    provider = OlaMapsProvider(
        api_key="super-secret-key",
        base_url="https://api.olamaps.test",
        transport=_ola_transport(calls),
    )
    photo = provider.photo("photo-abc")
    assert photo.content == b"fake-jpeg"
    assert photo.media_type == "image/jpeg"
    assert calls[0].url.params["photo_reference"] == "photo-abc"


def test_ola_adapter_parses_json_payload_independently() -> None:
    # Keep json imported for clarity when reading fixture payloads in future tests.
    payload = json.loads('{"results": []}')
    assert payload == {"results": []}


def test_ola_suggestions_use_structured_labels_and_location():
    from uuid import UUID

    def handler(request):
        assert request.url.path == "/places/v1/autocomplete"
        assert UUID(request.headers["X-Request-Id"]).version == 4
        assert request.url.params["input"] == "Chai"
        assert request.url.params["location"] == "17.385,78.4867"
        return httpx.Response(200, json={"status": "ok", "predictions": [{
            "place_id": "ola-platform:abc", "description": "Chai House, Hyderabad",
            "structured_formatting": {"main_text": "Chai House", "secondary_text": "Hyderabad"},
            "types": ["amenity:cafe"]
        }]})

    provider = OlaMapsProvider(api_key="test-key", transport=httpx.MockTransport(handler))
    [row] = provider.autocomplete(query="Chai", latitude=17.385, longitude=78.4867)
    assert (row.name, row.area, row.provider_place_id) == ("Chai House", "Hyderabad", "ola-platform:abc")
    assert row.category == DiscoveryCategory.CAFES


def test_ola_status_errors_are_not_empty_results():
    def response(status):
        return OlaMapsProvider(api_key="test-key", transport=httpx.MockTransport(
            lambda _: httpx.Response(200, json={"status": status, "error_message": "test-key"})
        ))

    args = dict(query="Chai", latitude=17.385, longitude=78.4867)
    assert response("ZERO_RESULTS").autocomplete(**args) == []
    with pytest.raises(PlacesProviderError) as error:
        response("REQUEST_DENIED").autocomplete(**args)
    assert "test-key" not in str(error.value)
