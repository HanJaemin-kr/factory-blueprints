# Pump handover

[Run locally](../../README.md#run-locally) · [Import the flow](flows.json)

## How the local AAS lookup works

The [AAS environment](aas.json) contains two pump shells. The lookup maps the local asset ID to a global ID such as `urn:factory-blueprints:asset:pump-01`. Each shell references an Installations submodel. Each fitting points to a shared specification submodel through a ReferenceElement. The dates belong to the installation, so replacing one pump's bearing leaves the other pump unchanged.

| Asset | Installed at (UTC) | Removed at (UTC) | Model | Outer-race order |
| --- | --- | --- | --- | --- |
| pump-01 | 2026-04-02 10:00 | 2026-05-13 09:00 | BearingA | 3.6 |
| pump-01 | 2026-05-13 09:00 | Open | BearingB | 4.0 |
| pump-02 | 2026-04-01 00:00 | Open | BearingA | 3.6 |

[The resolver](bearing.js) uses `InstalledAt <= capturedAt < RemovedAt`. A missing end means the fitting is still in place. A missing or overlapping fitting, unresolved reference or invalid order stops the message with a Function node error. The sample covers one bearing position per pump. Add a position identifier before modeling multiple bearings on a shaft.

Try changing **pump-01 / Bearing impacts** in the editor to `2026-05-13T09:00:00Z` for `capturedAt`. At 1,500 rpm the report should now show BearingB, 100 Hz and WO-104. Pump 02 still uses BearingA.

### Optional server reads

Run `docker compose up -d basyx` and set BASYX_URL to http://127.0.0.1:18081 before starting Node-RED to load the same JSON from a read-only mount. The default port is 18081 on loopback. Set `BASYX_PORT` for Compose and use that port in `BASYX_URL` if necessary. Recreate the container after editing the fixture with `docker compose up -d --force-recreate basyx`.

The [reader](basyx.js) uses the sample's shell naming convention, checks the returned global asset ID in the resolver and follows the references at capture time. For each input it reads the shell, installation history and active specification. IDs in the URL use unpadded Base64URL. No connection is needed for the default embedded example.

A missing resource, an unexpected ID or a timeout (three seconds per request) stops the report. Inspect Debug and `docker compose logs basyx`. Clear BASYX_URL and restart Node-RED to choose the local source explicitly. Both modes still use synthetic waveforms and sample maintenance records.

### Editing the sample

The JSON follows the [AAS 3.0.1 environment schema](https://github.com/admin-shell-io/aas-specs-metamodel/blob/IDTA-01001-3-0-1_schemasV3.0.9/schemas/json/aas.json). Installations and BpfoOrder are example-specific conventions. The flow embeds the JSON and resolver to stay importable without a server or filesystem access. After editing aas.json or bearing.js, run these commands from the repository root and reload the saved flow as described in the [run instructions](../../README.md#run-locally).

```sh
node blueprints/pump-handover/sync-flow.js
npm test
```

## What changes between scenarios?

Both scenarios use the same deterministic noise. Pump 01 runs at 1,500 rpm and Pump 02 at 1,200 rpm. The **Bearing impacts** input adds a decaying 3 kHz vibration at each simulated impact. The diagnosis node examines the 2–4 kHz band.

At the sample time, the bearing in both pumps has an outer-race order of 3.6. At 1,500 rpm the shaft turns 25 times per second, so the expected ball pass frequency of the outer race (BPFO) is 3.6 × 25 = 90 Hz. At 1,200 rpm the same model gives 3.6 × 20 = 72 Hz. Compare the strength of the signal there and the harmonics in the finding.

| Report field | How to read it |
| --- | --- |
| `assetId`, `capturedAt` | Equipment and measurement time in UTC |
| `bearingSource` | `local` for the embedded sample or `basyx` for server reads |
| `bearing` | Model, specification ID and dimensionless BPFO order from the AAS |
| `rpm`, `bpfoHz` | Shaft speed and expected outer-race frequency |
| `bpfoRatio` | Amplitude relative to the local background, not a probability |
| `findings`, `warnings` | Rule-based indicators and analysis limitations |
| `lastService` | Latest matching work order at or before the measurement, or null |
| `simulated` | True for both sample inputs |

## Why use the capture time?

The sample was taken at 08:00 UTC on May 12. Pump 02 was serviced half an hour earlier, and Pump 01 had a bearing replacement on May 13. A query for the latest work order alone would give misleading context. The flow filters by asset and time, then selects the latest eligible record. An inspection next to an alert does not establish its cause.


## MQTT input

Run `docker compose up -d mqtt`, click **Start MQTT**, then run `node blueprints/pump-handover/publish.js pump-02 impacts`.
