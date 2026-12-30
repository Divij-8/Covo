from base64 import b64encode
from io import BytesIO

from PIL import Image

from tests.test_places_api import _create_group, _headers, _invite_and_join

OWNER = _headers("asha")
FRIEND = _headers("dev")
OUTSIDER = _headers("jay")


def test_guide_and_group_preferences(api_client):
    c = api_client
    gid = _create_group(c, "asha")["id"]
    _invite_and_join(c, "asha", gid, "dev")
    base = f"/api/v1/groups/{gid}"
    prefs = base + "/preferences"
    assert c.get(prefs, headers=OUTSIDER).status_code == 404
    wish = {"budget_max": 600, "preferred_categories": ["cafes"]}
    assert c.patch(prefs, json=wish, headers=FRIEND).status_code == 403
    assert c.patch(prefs, json=wish, headers=OWNER).status_code == 200
    assert c.get(prefs, headers=FRIEND).json() == wish
    assert c.patch(prefs, json={"budget_max": -1}, headers=OWNER).status_code == 422
    guide = c.get("/api/v1/places/guide", headers=OWNER).json()
    assert len(guide["results"]) >= 8
    saved = c.post(
        base + "/places", json={"provider": "guide", "provider_place_id": "cafe"}, headers=OWNER
    ).json()
    marks = base + "/marks"
    mark = marks + "/" + saved["place_id"]
    assert c.patch(mark, json={"favorite": True}, headers=FRIEND).status_code == 204
    assert c.get(marks, headers=OWNER).json() == []
    assert (
        c.patch(mark, json={"note": "Window seat", "visited": True}, headers=FRIEND).status_code
        == 204
    )
    assert c.get(marks, headers=FRIEND).json()[0]["favorite"]
    shared = c.get(marks, headers=OWNER).json()[0]
    assert shared["note"] == "Window seat" and shared["visited"] and not shared["favorite"]
    assert c.get(marks, headers=OUTSIDER).status_code == 404
    other = _create_group(c, "asha")["id"]
    invalid = {"title": "Coffee", "stops": [{"name": "Cafe", "place_id": saved["place_id"]}]}
    assert c.post(f"/api/v1/groups/{other}/outings", json=invalid, headers=OWNER).status_code == 404


def test_idea_to_album(api_client):
    c = api_client
    gid = _create_group(c, "asha")["id"]
    _invite_and_join(c, "asha", gid, "dev")
    other = _create_group(c, "asha")["id"]
    board = f"/api/v1/groups/{gid}/outings"
    idea = {
        "title": "Dawn",
        "kind": "ride",
        "stops": [{"name": "Lake"}, {"name": "Cafe", "day": 2}],
    }
    assert c.get(board, headers=OUTSIDER).status_code == 404
    assert c.post(board, json=idea, headers=OUTSIDER).status_code == 404
    assert c.post(board, json={**idea, "link": "javascript:abc"}, headers=OWNER).status_code == 422
    assert c.post(board, json={**idea, "state": "planned"}, headers=OWNER).status_code == 422
    oid = c.post(board, json=idea, headers=OWNER).json()["id"]
    item = board + "/" + oid
    foreign = f"/api/v1/groups/{other}/outings/{oid}"
    assert c.patch(foreign + "/me", json={"vote": True}, headers=OWNER).status_code == 404
    assert c.delete(item, headers=FRIEND).status_code == 403
    for _ in range(2):
        assert (
            c.patch(
                item + "/me",
                json={"vote": True, "slots": ["2025-10-20T10:00:00+05:30"], "limit": 400},
                headers=FRIEND,
            ).status_code
            == 204
        )
    assert len(c.get(board, headers=OWNER).json()[0]["contributions"]) == 2
    plan = {**idea, "state": "planned", "start": "2025-10-20T10:00:00+05:30", "revision": 1}
    assert c.patch(item, headers=OWNER, json=plan).status_code == 200
    assert c.patch(item, headers=FRIEND, json=plan).status_code == 409
    assert c.patch(item + "/me", json={"vote": False}, headers=FRIEND).status_code == 409
    assert (
        c.patch(item + "/me", json={"rsvp": "going", "spent": 300}, headers=FRIEND).status_code
        == 204
    )
    assert c.post(item + "/photos", json={"data": "bad"}, headers=OWNER).status_code == 409
    assert (
        c.patch(item, headers=OWNER, json={**plan, "state": "completed", "revision": 2}).status_code
        == 200
    )
    assert c.patch(item + "/me", json={"memory": "Sunrise!"}, headers=FRIEND).status_code == 204
    assert c.post(item + "/photos", json={"data": "bad"}, headers=OWNER).status_code == 422
    img = BytesIO()
    Image.new("RGB", (8, 8)).save(img, "PNG")
    photo = c.post(
        item + "/photos", json={"data": b64encode(img.getvalue()).decode()}, headers=OWNER
    ).json()["id"]
    suffix = "/photos/" + photo
    assert c.get(foreign + suffix, headers=OWNER).status_code == 404
    assert c.get(item + suffix, headers=OUTSIDER).status_code == 404
    assert c.get(item + suffix, headers=FRIEND).headers["content-type"] == "image/jpeg"
    assert c.delete(item + suffix, headers=FRIEND).status_code == 403
    assert c.delete(item + suffix, headers=OWNER).status_code == 204
    assert c.delete(item, headers=OWNER).status_code == 204
