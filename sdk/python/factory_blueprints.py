"""Read-only client for the local Factory Blueprints evidence API."""

import json
import re
from datetime import datetime
from http.client import HTTPConnection, HTTPException
from urllib.parse import quote, urlencode

__all__ = ["EvidenceClient", "EvidenceError"]


class EvidenceError(Exception):
    def __init__(self, code, status, message):
        super().__init__(message)
        self.code = code
        self.status = status


def _invalid():
    raise EvidenceError("invalid_request", 400, "Check identifiers, origin and review_as_of")


def _verify(ok):
    if not ok:
        raise EvidenceError("invalid_response", None, "Inconsistent evidence response")


def _identifier(value):
    return isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}", value)


def _identity(row):
    if not isinstance(row, dict):
        return None
    parts = [row.get(k) for k in ("siteId", "idOrigin", "eventId")]
    if _identifier(parts[0]) and parts[1] in ("publisher", "receiver") and _identifier(parts[2]):
        return [quote(value, safe="") for value in parts]
    return None


def _instant(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
        r"(?:\.[0-9]{1,3})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])", value
    ):
        return None
    try:
        # Python 3.8 requires three or six fractional digits.
        value = re.sub(r"\.([0-9]{1,2})(?=[Z+-])", lambda m: m[0].ljust(4, "0"), value)
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _summary(row):
    parts = _identity(row)
    _verify(parts and row.get("event") == "urn:factory-blueprints:ref:event:" + ":".join(parts)
            and _identifier(row.get("assetId")) and _identifier(row.get("measurementPointId"))
            and isinstance(row.get("simulated"), bool) and _instant(row.get("capturedAt")))
    return "/v1/events/" + "/".join(parts)


class EvidenceClient:
    def __init__(self, *, port=18082):
        if type(port) is not int or not 1 <= port <= 65535:
            _invalid()
        self._port = port

    def _read(self, path, params=None):
        conn = HTTPConnection("127.0.0.1", self._port, timeout=5)
        try:
            conn.request("GET", path + ("?" + urlencode(params) if params else ""))
            response = conn.getresponse()
            if response.status == 400:
                _invalid()
            if response.status == 404:
                raise EvidenceError("event_not_found", 404, "Event not found")
            if response.status != 200:
                raise EvidenceError("evidence_unavailable", response.status, "Evidence API unavailable")
            data = json.loads(response.read())
            _verify(isinstance(data, dict))
            return data
        except (OSError, HTTPException) as exc:
            raise EvidenceError("evidence_unavailable", None, "Cannot reach evidence API") from exc
        except ValueError as exc:
            raise EvidenceError("invalid_response", None, "Invalid JSON") from exc
        finally:
            conn.close()

    def health(self):
        data = self._read("/health")
        _verify(data.get("status") == "ready" and type(data.get("events")) is int and data["events"] >= 0)
        return data

    def list_events(self, *, site_id=None, asset_id=None):
        params = {}
        for key, value in (("siteId", site_id), ("assetId", asset_id)):
            if value is not None:
                if not _identifier(value):
                    _invalid()
                params[key] = value
        data = self._read("/v1/events", params)
        events = data.get("events")
        _verify(isinstance(events, list) and type(data.get("count")) is int and data["count"] == len(events))
        for row in events:
            _summary(row)
            _verify(all(row.get(k) == v for k, v in params.items()))
        return events

    def get_evidence(self, event, *, review_as_of=None):
        parts = _identity(event)
        if not parts or (review_as_of is not None and not _instant(review_as_of)):
            _invalid()
        path = "/v1/events/" + "/".join(parts)
        record = self._read(path, {"reviewAsOf": review_as_of} if review_as_of else {})
        row = record.get("summary")
        _verify(_summary(row) == path)
        captured = _instant(row["capturedAt"])
        cutoff = _instant(review_as_of) if review_as_of else captured
        _verify(all(row[k] == record.get(k) for k in ("event", "capturedAt", "simulated"))
                and all(k not in event or event[k] == row[k] for k in
                        ("event", "assetId", "capturedAt", "measurementPointId"))
                and _instant(record.get("reviewAsOf")) == cutoff and cutoff >= captured
                and all(isinstance(record.get(k), dict) for k in ("source", "analysis", "production", "stock"))
                and all(isinstance(record.get(k), str) for k in ("site", "asset", "part", "specification", "diagnosis"))
                and isinstance(record.get("peers"), list) and isinstance(record.get("hypotheses"), list))
        for hypothesis in record["hypotheses"]:
            _verify(isinstance(hypothesis, dict) and isinstance(hypothesis.get("reviews"), list))
            for review in hypothesis["reviews"]:
                completed = isinstance(review, dict) and _instant(review.get("completedAt"))
                _verify(completed and completed <= cutoff)
        return record
