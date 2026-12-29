# Pump handover

[Run locally](../../README.md#run-locally) · [Import the flow](flows.json)

## What changes between the two runs?

Both inputs use the same deterministic noise and a shaft rotating at 1,500 rpm. The **Bearing impacts** input adds a decaying 3 kHz vibration at each simulated impact. The diagnosis node examines the 2–4 kHz band.

The bearing in this example has an outer-race order of 3.6. At 1,500 rpm the shaft turns 25 times per second, so the expected ball pass frequency of the outer race (BPFO) is 3.6 × 25 = 90 Hz. Both runs have the same expected frequency. Compare the strength of the signal there and the harmonics in the finding.

| Report field | How to read it |
| --- | --- |
| `assetId`, `capturedAt` | Equipment and measurement time in UTC |
| `rpm`, `bpfoHz` | Shaft speed and expected outer-race frequency |
| `bpfoRatio` | Amplitude relative to the local background, not a probability |
| `findings`, `warnings` | Rule-based indicators and analysis limitations |
| `lastService` | Latest matching work order at or before the measurement, or null |
| `simulated` | True for both sample inputs |

## Why use the capture time?

The sample was taken at 08:00 UTC on May 12. Pump 02 was serviced half an hour earlier, and Pump 01 had a bearing replacement on May 13. A query for the latest work order alone would give misleading context. The flow filters by asset and time, then selects the latest eligible record. An inspection next to an alert does not establish its cause.

## Connect your own data

Replace **Simulate pump-01** with a source that emits these message properties.

| Property | Example | Source |
| --- | --- | --- |
| `msg.topic` | `pump-01` | Stable asset ID used in the work orders |
| `msg.capturedAt` | `2026-05-12T08:00:00Z` | Sensor timestamp including time zone |
| `msg.payload` | Array of acceleration samples in g | One axis, evenly sampled |
| `msg.sampleRate` | `16384` | Samples per second |
| `msg.rpm` | `1500` | Shaft speed for the recording |
| `msg.bearing.bpfo` | `3.6` | Outer-race order for the fitted bearing |
| `msg.simulated` | `false` | Mark the origin of the signal |

Replace **Look up service history** with your work order query. Keep the asset and time filters. Store timestamps with time zones and handle missing records explicitly. If a bearing has been replaced, use the geometry of the part fitted at capture time.

Choose a band that includes a resonance of the measured assembly and stays below half the sampling rate. Compare against labelled recordings at similar loads and speeds. Synthetic signals exercise the wiring and analysis rules. They do not establish field accuracy.
