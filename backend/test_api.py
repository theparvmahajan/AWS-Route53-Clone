"""Run: pip install pytest httpx && pytest"""
import os
import tempfile

os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp()}/test.db"

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def authed(client):
    assert client.post("/auth/login", json={"username": "admin", "password": "wrong"}).status_code == 401
    assert client.post("/auth/login", json={"username": "admin", "password": "admin123"}).status_code == 200
    return client


def test_requires_auth():
    with TestClient(app) as anon:
        assert anon.get("/hosted-zones").status_code == 401


def test_seed_and_search(authed):
    body = authed.get("/hosted-zones", params={"search": "internal"}).json()
    assert body["total"] == 1 and body["data"][0]["record_count"] == 5  # 3 + default NS/SOA


def test_zone_and_record_crud(authed):
    zone = authed.post("/hosted-zones", json={"name": "t.dev", "type": "Private"}).json()
    zid = zone["id"]
    assert zone["record_count"] == 2  # default NS + SOA

    rec = authed.post(f"/hosted-zones/{zid}/records", json={"name": "a.t.dev", "type": "A", "value": "1.2.3.4"})
    assert rec.status_code == 201
    assert authed.get(f"/hosted-zones/{zid}").json()["record_count"] == 3

    rid = rec.json()["id"]
    assert authed.put(f"/hosted-zones/{zid}/records/{rid}", json={"value": "bad"}).status_code == 422
    assert authed.put(f"/hosted-zones/{zid}/records/{rid}", json={"ttl": 60}).json()["ttl"] == 60
    assert authed.get(f"/hosted-zones/{zid}/records", params={"type": "AAAA"}).json()["total"] == 0

    assert authed.delete(f"/hosted-zones/{zid}/records/{rid}").status_code == 204
    default = authed.get(f"/hosted-zones/{zid}/records", params={"type": "NS"}).json()["data"][0]["id"]
    assert authed.delete(f"/hosted-zones/{zid}/records/{default}").status_code == 400  # defaults are protected
    assert authed.delete(f"/hosted-zones/{zid}").status_code == 204
    assert authed.get(f"/hosted-zones/{zid}").status_code == 404


@pytest.mark.parametrize("body", [
    {"type": "A", "value": "999.1.1.1"},
    {"type": "A", "value": "1.1.1.1\n2.2.2"},
    {"type": "MX", "value": "mail.t.dev"},
    {"type": "SRV", "value": "1 2 x.t.dev"},
    {"type": "CAA", "value": "0 issue letsencrypt.org"},
    {"type": "CNAME", "value": "a.t.dev\nb.t.dev"},
    {"type": "SOA", "value": "x"},
])
def test_record_validation(authed, body):
    zid = authed.get("/hosted-zones").json()["data"][0]["id"]
    assert authed.post(f"/hosted-zones/{zid}/records", json={"name": "x", **body}).status_code == 422


def test_multi_value_and_alias(authed):
    zid = authed.get("/hosted-zones").json()["data"][0]["id"]
    r = authed.post(f"/hosted-zones/{zid}/records", json={"name": "multi", "type": "A", "value": "1.1.1.1\n2.2.2.2"})
    assert r.status_code == 201 and r.json()["value"] == "1.1.1.1\n2.2.2.2"
    r = authed.post(f"/hosted-zones/{zid}/records", json={"name": "lb", "type": "A", "alias": True, "value": "x.elb.amazonaws.com"})
    assert r.json()["alias"] is True
    assert authed.get(f"/hosted-zones/{zid}/records", params={"alias": "true"}).json()["total"] >= 1


def test_export_import_bulk_delete(authed):
    zid = authed.post("/hosted-zones", json={"name": "bind.dev"}).json()["id"]
    zone_file = (
        "$ORIGIN bind.dev.\n$TTL 600\n"
        "@ IN SOA ns1.bind.dev. admin.bind.dev. ( 1 7200 900 1209600 86400 )\n"
        "@ IN A 192.0.2.1\nwww 300 IN CNAME @ ; comment\n@ IN MX 10 mail\n"
        '@ IN TXT "v=spf1 -all"\n_sip._tcp IN SRV 1 2 5060 sip\n@ IN A 999.9.9.9\n'
    )
    res = authed.post(f"/hosted-zones/{zid}/records/import", json={"content": zone_file}).json()
    assert res["imported"] == 5 and len(res["skipped"]) == 2  # SOA + invalid A

    bind_out = authed.get(f"/hosted-zones/{zid}/records/export", params={"format": "bind"}).text
    assert "10 mail.bind.dev." in bind_out and '"v=spf1 -all"' in bind_out
    assert len(authed.get(f"/hosted-zones/{zid}/records/export").json()["records"]) == 7  # + default NS/SOA

    rows = authed.get(f"/hosted-zones/{zid}/records").json()["data"]
    ids = [r["id"] for r in rows if r["type"] not in ("NS", "SOA")][:3]
    assert authed.post(f"/hosted-zones/{zid}/records/bulk-delete", json={"ids": ids}).status_code == 204
    assert authed.get(f"/hosted-zones/{zid}").json()["record_count"] == 4
    assert authed.get("/hosted-zones", params={"sort": "name", "order": "asc"}).status_code == 200


def test_record_names_are_normalised(authed):
    zid = authed.post("/hosted-zones", json={"name": "names.dev"}).json()["id"]
    for given, expected in [("@", "names.dev"), ("www", "www.names.dev"), ("api.names.dev.", "api.names.dev")]:
        r = authed.post(f"/hosted-zones/{zid}/records", json={"name": given, "type": "TXT", "value": "x"})
        assert r.json()["name"] == expected
