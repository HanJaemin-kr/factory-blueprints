"""Exercise the Python package against the same server as the JS contract tests."""

import json
import sys

from factory_blueprints import EvidenceClient, EvidenceError


def error(call):
    try:
        call()
    except EvidenceError as exc:
        return [exc.code, exc.status]
    raise AssertionError("Expected EvidenceError")


client = EvidenceClient(port=int(sys.argv[1]))
mode = sys.argv[2]
event = dict(siteId="factory-01", idOrigin="publisher", eventId="demo-pump-01-0730")
if mode == "offline":
    print(json.dumps(error(client.health)))
elif mode == "invalid":
    print(json.dumps(error(lambda: client.get_evidence(event))))
else:
    rows = client.list_events()
    first = next(r for r in rows if r["eventId"] == event["eventId"])
    print(json.dumps({
        "health": client.health(),
        "events": rows,
        "filtered": client.list_events(site_id="factory-02", asset_id="pump-01"),
        "records": [client.get_evidence(row) for row in rows],
        "early": client.get_evidence(first, review_as_of="2026-05-13T08:59:59.999Z"),
        "late": client.get_evidence(first, review_as_of="2026-05-13T18:00:00+09:00"),
        "errors": [
            error(lambda: client.get_evidence(dict(event, siteId="factory-02"))),
            error(lambda: client.get_evidence(dict(event, idOrigin="receiver"))),
            error(lambda: client.get_evidence(dict(event, eventId="../bad"))),
            error(lambda: client.get_evidence(first, review_as_of="2026-05-11T00:00:00Z")),
            error(lambda: client.get_evidence(first, review_as_of="2026-05-13T09:00:00")),
            error(lambda: client.get_evidence(dict(first, assetId="motor-01"))),
        ]
    }))
