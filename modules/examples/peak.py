"""One analyzer input on stdin, one result on stdout."""
import json
import sys

frame = json.load(sys.stdin)
signal = frame["signal"]
json.dump({
    "schemaVersion": frame["schemaVersion"],
    "event": frame["event"],
    "point": frame["point"],
    "analyzer": {"id": "sample-peak-py", "version": "1.0"},
    "status": "ok",
    "metrics": {"peak": {"value": max(map(abs, signal["values"])), "unit": signal["unit"]}},
    "findings": [],
    "warnings": ["Peak amplitude only."]
}, sys.stdout, allow_nan=False)
