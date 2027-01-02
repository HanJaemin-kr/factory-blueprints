# Pump handover

[Run locally](../../README.md#run-locally) · [Import the flow](flows.json)

Run `npm run anomaly:compare` for the [offline ML and vibration rule comparison](anomaly/README.md).

Run `npm run evidence:serve` to browse the [read-only evidence API](../../api/evidence/README.md) for the replayed events.

## How the local AAS lookup works

The [AAS environment](aas.json) contains three pump shells across two sites and one motor shell. The lookup maps the local asset ID to a global ID such as `urn:factory-blueprints:asset:pump-01`. Each shell references an Installations submodel. Each fitting points to a shared specification submodel through a ReferenceElement. The dates belong to the installation, so replacing one pump's bearing leaves the other pump unchanged.

| Asset | Installed at (UTC) | Removed at (UTC) | Model | Outer-race order |
| --- | --- | --- | --- | --- |
| pump-01 | 2026-04-02 10:00 | 2026-05-13 09:00 | BearingA | 3.6 |
| pump-01 | 2026-05-13 09:00 | Open | BearingB | 4.0 |
| pump-02 | 2026-04-01 00:00 | Open | BearingA | 3.6 |

[The resolver](bearing.js) uses `InstalledAt <= capturedAt < RemovedAt`. A missing end means the fitting is still in place. A missing or overlapping fitting, unresolved reference or invalid order stops the message with a Function node error. Each pump has one fitting at a time. The motor has two simultaneous fittings. [Site mapping](site.json) maps each radial point to the AAS Position property (DE or NDE). An unpositioned pump fitting uses null. The resolver matches position and time together. Service records can be asset-wide or restricted to the same point.

| Motor point at 1,500 rpm | AAS position | Fitting | Model | BPFO | Service |
| --- | --- | --- | --- | --- | --- |
| motor-de-radial | DE | FitDE | BearingA | 90 Hz | WO-201 |
| motor-nde-radial | NDE | FitNDE | BearingB | 100 Hz | WO-202 |

Try changing **pump-01 / Bearing impacts** in the editor to `2026-05-13T09:00:00Z` for `capturedAt`. At 1,500 rpm the report should now show BearingB, 100 Hz and WO-104. Pump 02 still uses BearingA.

### Optional server reads

[Run BaSyx](../../docs/GUIDE.md#optional-eclipse-basyx-server) to load the same JSON from a read-only mount. The default port is 18081 on loopback. Set `BASYX_PORT` for Compose and use that port in `BASYX_URL` if necessary. Recreate the container after editing the fixture with `docker compose up -d --force-recreate basyx`.

The [reader](basyx.js) uses the sample's shell naming convention, checks the returned global asset ID in the resolver and follows the references at capture time. For each input it reads the shell, installation history and active specification. IDs in the URL use unpadded Base64URL. No connection is needed for the default embedded example.

A missing resource, an unexpected ID or a timeout (three seconds per request) stops the report. Inspect Debug and `docker compose logs basyx`. Clear BASYX_URL and restart Node-RED to choose the local source explicitly. Both modes still use synthetic waveforms and sample maintenance records.

### Editing the sample

Run `npm run graph:query` to [query the offline relationship graph](../../knowledge/graph/README.md) generated from the sample reports.

The JSON follows the [AAS 3.0.1 environment schema](https://github.com/admin-shell-io/aas-specs-metamodel/blob/IDTA-01001-3-0-1_schemasV3.0.9/schemas/json/aas.json). The sample uses [project-specific semantic identifiers](../../knowledge/aas/README.md). Deploy `aas.json` and the flow together. The flow embeds the JSON and resolver to stay importable without a server or filesystem access. After editing aas.json, site.json, factory-02.json, sites.js, bearing.js, sensor.js, measurement.js, cmms.json, cmms.js, mes.json, mes.js, erp.json, erp.js, timestamp.js, impact.js, handover.js or the shared knowledge/core.js, core.json, equipment, AAS mapping, failure, diagnosis, maintenance and production files, run these commands from the repository root and reload the saved flow as described in the [run instructions](../../README.md#run-locally).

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
| `measurement` | [Versioned metadata](../../contracts/measurement.example.json) with ID, UTC times, location and units |
| `inputSource` | `inject` for built-in scenarios or `mqtt` for incoming frames |
| `bearingSource` | `local` for the embedded sample or `basyx` for server reads |
| `bearing` | Model, specification ID and dimensionless BPFO order from the AAS |
| `rpm`, `bpfoHz` | Shaft speed and expected outer-race frequency |
| `bpfoRatio` | Amplitude relative to the local background, not a probability |
| `findings`, `warnings` | Rule-based indicators and analysis limitations |
| `production` | Sample MES snapshot ID, match status, unique run or overlapping candidates |
| `inventory` | Historical ERP item, reservation evidence and available quantity in individual units |
| `maintenance` | CMMS snapshot, completion status, open orders, completions and cancellations at capture time |
| `productionTrace` | [Production and materials](../../knowledge/production/README.md) with site-scoped order, lot, item, stock and reservation identifiers |
| `maintenanceTrace` | [Work orders, completed actions and inspection outcomes](../../knowledge/maintenance/README.md) visible at capture time |
| `diagnosis` | [Observation, analysis, evidence and suspected faults](../../knowledge/diagnosis/README.md) with links to the original findings |
| `failureModes` | [Failure mode candidates](../../knowledge/failure/README.md) linked to source finding indexes and applicable targets |
| `equipment` | [Equipment graph](../../knowledge/equipment/README.md) matched by site, asset, measurement point and capture time, checked against the AAS |
| `analyzerResult` | [Analyzer v1.0](../../contracts/analyzer/README.md) with event and point references, version, unit-bearing metrics, findings and warnings |
| `aasMapping` | [AAS source names and semantic identifiers](../../knowledge/aas/README.md) for the selected installation and bearing specification |
| `semantics` | [Shared references](../../knowledge/README.md) scoped by site, with the capture instant and vocabulary version |
| `impact` | [Production review](../../docs/GUIDE.md#review-possible-production-impact) with candidate runs, evidence, unknowns and checks |
| `lastService` | Unique latest completed work order at capture time, or null |
| `simulated` | True for both sample inputs |

## Review logic

[assessImpact](impact.js) uses the existing time-scoped lookups. With a finding, one matching run is a review candidate, overlapping runs stay ambiguous and a gap leaves attribution unresolved. Without findings the MES match remains in `production` for context only. A missing analysis result is unresolved. These states describe review scope, not severity.

The report preserves source IDs and analysis warnings. Follow `impact.evidence` into `findings`, `production`, `inventory` and `maintenance` for the underlying records. New InfluxDB writes include the review in the report JSON. Existing records retain their original evidence.

## Why use the capture time?

The sample was taken at 08:00 UTC on May 12. Pump 02 was serviced half an hour earlier, and Pump 01 had a bearing replacement on May 13. A query for the latest work order alone would give misleading context. The flow filters by asset and time, then selects the latest eligible record. An inspection next to an alert does not establish its cause.

## CMMS order history

**Look up service history** embeds the [CMMS snapshot](cmms.json) and [resolver](cmms.js). The demo models one lifecycle per order. Opening precedes starting, and starting is required for completion. Cancellation may occur before or after starting. The resolver checks the site, asset and optional point, then reconstructs state using event times up to and including capture. Snapshot coverage includes its start and excludes its end. The fixture has no separate posting timestamps or reopened work orders.

`maintenance.status` describes the latest completion lookup. A unique result is `matched`. No eligible completion is `no-completion`, a tie is `ambiguous`, and missing coverage is `outside-coverage`. Invalid timestamps, inconsistent transitions or duplicate order IDs for the asset yield `invalid`. Only `matched` populates `lastService`. Its `at` field remains the completion time for Grafana. Existing stored reports are unchanged.

Use the [CLI examples](../../docs/GUIDE.md#trace-cmms-work-orders-and-completions) to compare states. CMMS orders do not set the installed bearing, production lot or available inventory. Those come from AAS, MES and ERP respectively.

## Production at capture time

**Look up MES production** runs after service lookup for both input paths. The [resolver](mes.js) reads a [sample snapshot](mes.json) for one site and line. Its asset list defines coverage. Run IDs identify intervals, and multiple lots may share a production order. Both motor ends share a lot even when their maintenance records differ.

- Each interval uses `start <= capturedAt < end`. Use timestamps with explicit zones. The snapshot ID and run IDs identify the evidence.
- `outside-coverage` distinguishes unknown coverage from `unmatched` within the snapshot. Overlaps retain all candidates with `match: null`. Invalid intervals and duplicate run IDs raise errors.
- New reports include `production` in the stored JSON. Existing reports keep their original evidence. Replaying a stored event ID does not backfill its MES context. Try the [CLI examples](../../docs/GUIDE.md#trace-a-production-lot-in-the-sample-mes).

## Replacement inventory at capture time

**Look up ERP stock** runs independently of the MES match. The [resolver](erp.js) uses site and AAS specification ID to select one item in the [sample warehouse](erp.json). Snapshots use `start <= capturedAt < end`. Each balance lists all active reservations for that item in individual units (EA). The fixture assumes one-to-one replacement and no other stock restrictions.

- `available` and `unavailable` indicate positive and zero free stock respectively. Each report references the same shared stock for a given item and snapshot.
- `over-reserved` preserves the totals for review. `unmapped` means no item mapping, `missing` means no balance and `outside-coverage` means the site or time is outside the fixture. `ambiguous` and `invalid` flag conflicting or malformed data. These states leave `available` null.
- The stored JSON includes inventory for new reports. Existing observations retain their original evidence. See the [CLI examples](../../docs/GUIDE.md#check-bearing-stock-in-the-sample-erp).

## Site mapping

[Compare both sites](../../docs/GUIDE.md#compare-two-sites-at-the-same-instant). The MQTT prefix selects the site before equipment codes are resolved. An optional `siteId` in the frame must agree. The frame asset code must match the topic. Original Inject scenarios default to factory-01. The AAS key is unique across sites even when their local asset IDs coincide.

[sites.js](sites.js) converts the western export's batch, stock and repair fields when the flow is built. The runtime keeps the original timestamp in `siteMapping.sourceTimestamp` and uses `measurement.capturedAt` in UTC for joins. Each lookup selects its own site snapshot. To add a site, supply its profile, map local records to the three existing fixture shapes, assign a unique MQTT prefix and AAS shell, regenerate the flow and run the comparison tests. Recreate BaSyx after updating its mounted fixture.

## MQTT input

[Start the local demo](../../docs/GUIDE.md#optional-mqtt-input). **Start MQTT** subscribes to `plant/line-1/+/vibration` and `west/cell-7/+/vibration` at QoS 1 on `127.0.0.1:11883`. The broker accepts anonymous clients for local tests. Use a separately configured, authenticated broker for field use. Start the subscriber before publishing. The last 32 accepted publisher IDs are checked in memory. See the [measurement contract](../../contracts/README.md) for retry and correction behavior.

Send one non-retained UTF-8 JSON object per recording, under the broker's 1 MiB packet limit. For example, publish to `plant/line-1/pump-01/vibration` using the fields below. The [publisher](publish.js) generates complete test frames. The [decoder](sensor.js) rejects malformed frames and retained replays before the AAS lookup. Look for warnings in Debug.

| JSON key | Example | Meaning |
| --- | --- | --- |
| schemaVersion | 1.0 (string) | Send together with eventId for retry detection |
| eventId | pump-01-impacts-001 | Unique at this site, stable across retries |
| supersedesEventId | pump-01-impacts-000 | Optional reference for a correction |
| assetId | pump-01 | Must match the topic and the AAS asset |
| measurementPointId | motor-de-radial | Required for motor-01. Use motor-de-radial or motor-nde-radial. Optional for single-point pumps. |
| capturedAt | 2026-05-12T08:00:00Z | Capture timestamp with seconds and timezone |
| sampleRate | 16384 | Integer samples per second, 8001 through 65536 for this demo |
| samples | Array of 16384 numbers | Exactly one second of evenly spaced single-axis acceleration |
| unit | g | Acceleration unit |
| rpm | 1500 | Positive shaft speed for this recording |
| simulated | true | Use false only for data actually measured by a sensor |

**Validate sensor frame** passes only these readings to **Resolve bearing from AAS**. The second output routes the waveform directly to **Check bearing**, keeping the original samples. Bearing parameters come from AAS. The first output keeps the built-in simulator for the ten scenario buttons. The MQTT input works with either local AAS data or BaSyx.

Replace **Look up service history** with your work order query. Keep the asset, point and time filters. Store timestamps with time zones and handle missing records explicitly. If a bearing has been replaced, use the geometry of the part fitted at capture time.

Choose a band that includes a resonance of the measured assembly and stays below half the sampling rate. Compare against labelled recordings at similar loads and speeds. Synthetic signals exercise the wiring and analysis rules. They do not establish field accuracy.
