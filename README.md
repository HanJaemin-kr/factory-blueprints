# Factory Blueprints

[한국어](README.ko.md) · [Search blueprints](catalog/README.md) · [Run locally](#run-locally) · [Roadmap](#roadmap) · [First contributions](#first-contributions)

**Can the same manufacturing question be answered at two different sites?** Factory Blueprints shares runnable examples, sample data, design decisions and tests so teams can reuse manufacturing knowledge across plants.

The first example covers pump handover. Our goal is to connect equipment, production and inventory records through Asset Administration Shells (AAS) and ontologies, then give developers common interfaces for diagnostics and industrial AI.

![Factory vision linking pump assets through AAS, the MES production line, ERP inventory, CMMS maintenance and an AI-assisted control room.](docs/images/factory-overview.png)

*Factory vision · Connect asset specifications (AAS), production orders (MES), inventory (ERP) and maintenance records (CMMS) so AI can help operators review decisions.*

## Pump handover

**Steps 01 through 22 run today.** Which bearing was fitted when vibration increased, and what maintenance had already been completed?

![Motor-driven pump with an amber vibration sensor on the bearing housing and an enlarged cutaway of the ball bearing supporting the shaft.](docs/images/pump-assembly.png)

The amber sensor measures vibration at the pump bearing housing. The inset shows the ball bearing supporting the shaft. The coupling guard is omitted for clarity.

Two simulated pumps use the same bearing model at different speeds. The default flow reads local JSON. MQTT input and Eclipse BaSyx lookups are independently optional. Field accuracy has yet to be evaluated.

<details>
<summary>Compare the Inject and MQTT paths</summary>

```mermaid
flowchart TD
    I["Inject · asset, point and scenario"] --> R["Find bearing at capture time"]
    A["AAS · local JSON or BaSyx"] --> R
    M["MQTT · validated waveform"] --> R
    R -->|Inject| S["Generate waveform"]
    R -->|MQTT| V["Node-RED · analyze vibration"]
    S --> V
    V --> W["Sample CMMS · open orders and completions"]
    W --> P["Sample MES · production order and lot"] --> I2["Sample ERP · check replacement stock"]
    I2 --> REV["Review possible production impact"] --> D["Shift report · Debug"]
    classDef source fill:#e8f1ff,stroke:#4774aa,color:#12375f
    classDef result fill:#dcf6ed,stroke:#168069,color:#08473b
    class I,A,M source
    class R,D result
```

</details>

[Flow](blueprints/pump-handover/flows.json) · [AAS sample](blueprints/pump-handover/aas.json) · [Design notes](blueprints/pump-handover/README.md)

### Run locally

Use Node.js 24 and npm. The example runs on your computer with simulated data.

```sh
git clone https://github.com/HanJaemin-kr/factory-blueprints.git
cd factory-blueprints
npm ci --ignore-scripts
npm start
```

1. Open [Node-RED](http://127.0.0.1:1888) and select the **Debug** sidebar.
2. Click the **Baseline** and **Bearing impacts** buttons for each pump.
3. Expand `bearing`, `findings`, `lastService`, `maintenance`, `production` and `inventory` in each **Shift report**.

| Pump | Speed | Bearing | Expected BPFO | Last work order |
| --- | --- | --- | --- | --- |
| pump-01 | 1,500 rpm | BearingA | 90 Hz | WO-102 · Inspect coupling |
| pump-02 | 1,200 rpm | BearingA | 72 Hz | WO-103 · Align shaft |

For each pump, **Baseline** has an empty findings list and **Bearing impacts** produces an `outer-race` finding. The expected frequency stays the same across the two scenarios.

### Trace one measurement

This example follows the `pump-01` impact scenario with MQTT and BaSyx enabled. The waveform shows part of the one-second simulated recording.

![The pump-01 MQTT frame goes through validation, BaSyx lookup and vibration analysis. The report pairs the 90 Hz outer-race finding with coupling inspection WO-102.](docs/images/flow.en.png)

Why does the report leave out the bearing replacement? It happened **the next day**. [Read the design notes and adapt the flow](blueprints/pump-handover/README.md).

The editor binds to localhost. Use an isolated development machine with trusted inputs. Stop it with Ctrl+C. The first launch copies the flow to `.runtime/flows.json`. Later launches keep your edits. To reload the example, stop Node-RED, move that file to a backup location and restart. To contribute changes, export the tab and update the [source flow](blueprints/pump-handover/flows.json).

### Optional MQTT input

From the repository root run `docker compose up -d mqtt`, then `npm start`. If using an older runtime flow, back it up and reload as described above. In Node-RED click **Start MQTT** and wait for **Pump MQTT** to connect. In another terminal run:

```sh
node blueprints/pump-handover/publish.js pump-01 baseline
node blueprints/pump-handover/publish.js pump-02 impacts
```

Check **Shift report** for `inputSource: mqtt` and `simulated: true`. The example publisher sends synthetic waveforms. Click **Stop MQTT** to disconnect. All ten scenario buttons work with the broker off. [Message format and local broker settings](blueprints/pump-handover/README.md#mqtt-input).

Expand `measurement` to check the [event ID, capture time and installation](contracts/measurement.example.json). The flow suppresses duplicate reports for the last 32 publisher IDs in memory. Each publisher invocation creates a new recording ID.

### Compare two motor bearings

Select **motor-01 DE** and **motor-01 NDE** in the same flow. Run **Baseline** and **Bearing impacts** for each. Both ends turn at 1,500 rpm. Only the impact samples should produce an outer-race finding.

| End | Measurement point | Fitting / model | Expected BPFO | Service |
| --- | --- | --- | --- | --- |
| Drive end | `motor-de-radial` | FitDE / BearingA | 90 Hz | WO-201 |
| Non-drive end | `motor-nde-radial` | FitNDE / BearingB | 100 Hz | WO-202 |

With MQTT started, send both recordings to `plant/line-1/motor-01/vibration`. Each frame must name its point. An unknown or missing motor point stops the lookup.

~~~sh
node blueprints/pump-handover/publish.js motor-01 impacts motor-de-radial
node blueprints/pump-handover/publish.js motor-01 impacts motor-nde-radial
~~~

With storage enabled, run `npm run influx:read -- motor-01` and compare `measurement.measurementPointId` and `lastService.workOrder`.

### Optional Eclipse BaSyx server

To use the [BaSyx AAS Environment](https://wiki.basyx.org/en/latest/content/user_documentation/basyx_components/v2/aas_environment/index.html), stop Node-RED first. Run these commands from the repository root with Docker Compose and Node.js 24. Check that the first request returns both pump shells before continuing. If startup takes a few seconds, retry the request.

```sh
docker compose up -d basyx
curl -fsS http://127.0.0.1:18081/shells
BASYX_URL=http://127.0.0.1:18081 npm test
BASYX_URL=http://127.0.0.1:18081 npm start
```

[PowerShell instructions](README.ko.md#basyx). Verify `bearingSource` is `basyx` in **Shift report**. Use the current flow and this project's settings.js. After a previous installation, reload the example as described above. Stop Node-RED and run `docker compose down` to remove the demo server. The in-memory repository resets on restart.

### Already using Node-RED?

Install [node-red-contrib-vibration](https://github.com/HanJaemin-kr/node-red-contrib-vibration) 0.4.0 in a local Node-RED environment and import [flows.json](blueprints/pump-handover/flows.json) via **Menu → Import**. Open Debug after deploying.

### Optional InfluxDB storage

The default flow runs offline. Stop Node-RED and reload the latest example as described above. With Docker running, execute these commands from the repository root. Run the first command only once. Keep `.env.influx` private and retain it with the demo volumes. It contains the local admin password and token.

~~~sh
npm run influx:init
docker compose --env-file .env.influx -p factory-step10 up -d --wait influx
npm run start:influx
~~~

Run **Baseline** and **Bearing impacts** for **pump-01**. In another terminal read the latest 20 reports by capture time. Look for two distinct `eventId` values with the same `capturedAt`. Stop Node-RED before the second command, which writes test records to the same demo bucket.

~~~sh
npm run influx:read -- pump-01
npm run test:influx
~~~

Storage mode emits the report after a successful write. On failure check Debug and resend the event. Stop the database with `docker compose --env-file .env.influx -p factory-step10 stop influx` to retain data. See [storage limits](contracts/README.md#delivery-and-correction-rules).

### Explore the Grafana dashboard

Create `.env.influx` as described above. Run `npm run grafana:init` only once. Keep `.env.grafana` private. It contains a bucket-scoped read token and the Grafana admin password. Local users can view the demo bucket without signing in. Use synthetic data only.

~~~sh
docker compose -p factory-step10 --env-file .env.influx up -d --wait influx
npm run grafana:init
npm run grafana:seed
docker compose -p factory-step10 --env-file .env.influx up -d grafana
npm run test:grafana
~~~

[Open Grafana](http://127.0.0.1:13000/d/factory-handover/overview) and switch **Asset / point** between both pumps and both motor ends. The default hour begins at 09:00 UTC on May 12, 2026. Include 08:00 UTC to see the earlier Inject examples.

![Motor drive end showing ten reports, seven findings, two empty windows and service WO-201](docs/images/grafana.png)

- Blue shows the five-minute mean BPFO signal-to-background ratio. Green counts reports. The 09:25 and 09:30 windows are deliberately empty. Missing reports alone cannot establish sensor failure.
- Match the event in **Shift evidence** to **Source reports**. Hover over **Report** and click the eye icon to inspect the stored JSON, including evidence and warnings. Each table shows up to 100 recent rows.
- The seed sends synthetic frames through the MQTT input path without a broker. It writes 40 reports with repeatable IDs. The checks assume only those fixtures in the demo hour.

Stop with `docker compose -p factory-step10 --env-file .env.influx stop grafana influx`.

### Trace a production lot in the sample MES

At 08:00 UTC on May 12, 2026, **pump-01** maps to **PO-501 / LOT-A** and **pump-02** to **PO-504 / LOT-E** on the same line. Compare `production.match` and the separate maintenance order in `lastService.workOrder` in **Shift report**.

Query the [read-only MES fixture](blueprints/pump-handover/mes.json) from the repository root without Node-RED or a database.

~~~sh
npm run mes:lookup -- pump-01 2026-05-12T08:30:00Z
npm run mes:lookup -- pump-01 2026-05-12T09:15:00Z
npm run mes:lookup -- pump-01 2026-05-12T09:45:00Z
~~~

| Capture time (UTC) | `production.status` | Result for pump-01 |
| --- | --- | --- |
| 08:30 | `matched` | PO-501 changes from LOT-A to LOT-B |
| 09:15 | `unmatched` | No matching run within the snapshot |
| 09:45 | `ambiguous` | Both PO-502 / LOT-C and PO-503 / LOT-D remain candidates |
| 10:00 | `outside-coverage` | Snapshot coverage ends |

The lookup uses site, line, equipment and capture time. Each run includes its start and excludes its end. Only one matching run populates `match`. Inspect `candidates` for overlaps. Missing records leave the vibration report intact. A gap alone cannot establish a line stop, and a vibration finding cannot establish a defective lot.

### Check bearing stock in the sample ERP

**Two units on hand can mean zero available when both are reserved.** Inspect `inventory` in the shift report for the balance at capture time. The [ERP fixture](blueprints/pump-handover/erp.json) models one warehouse per site. Equipment using the same item shares one balance. Do not sum availability across reports.

| Capture (UTC) | Asset and point | Item | On hand | Reserved | Available |
| --- | --- | --- | ---: | ---: | ---: |
| May 12 08:00 | Pump 01 | BRG-A | 8 | 5 | 3 |
| May 12 08:00 | Motor non-drive end | BRG-B | 2 | 2 | 0 |
| May 13 09:00 | Pump 01 at replacement | BRG-B | 4 | 1 | 3 |

Run these examples from the repository root without a server.

~~~sh
npm run erp:lookup -- pump-01 2026-05-12T08:00:00Z
npm run erp:lookup -- motor-01 2026-05-12T08:00:00Z motor-nde-radial
npm run erp:lookup -- pump-01 2026-05-13T09:00:00Z
~~~

The AAS installation selects `bearing.specificationId`, which maps to an ERP item. Trace the calculation through `snapshotId` and `reservationIds`. A null `available` signals uncertainty such as missing or conflicting balances or excess reservations. The example reads historical stock only. It does not reserve, issue or purchase parts.

### Trace CMMS work orders and completions

At 08:00 UTC on May 12, pump-01 is assigned to MES production order PO-501. The CMMS bearing replacement WO-104 is open, while WO-102 remains the last completed service. Cancelled WO-105 never counts as a completion.

| Capture (UTC) | WO-104 state | Latest completion | Installed bearing |
| --- | --- | --- | --- |
| May 12 08:00 | Open | WO-102 coupling inspection | BearingA |
| May 13 08:00 | In progress | WO-102 coupling inspection | BearingA |
| May 13 09:00 | Completed | WO-104 bearing replacement | BearingB |

Query the [read-only CMMS fixture](blueprints/pump-handover/cmms.json) from the repository root. These commands show maintenance history. Check `bearing` in the Node-RED report for the installed model.

~~~sh
npm run cmms:lookup -- pump-01 2026-05-12T08:00:00Z
npm run cmms:lookup -- pump-01 2026-05-13T08:00:00Z
npm run cmms:lookup -- pump-01 2026-05-13T09:00:00Z
~~~

Use `maintenance.openOrders` for open and in-progress work, `completed` for completion history and `cancelled` for cancellations. Later transitions stay hidden. When two orders share the latest completion time, `lastService` is null and `maintenance.completed` preserves both candidates.

### Compare two sites at the same instant

Both plants use `pump-01`. Identify equipment by site and asset together. After installing dependencies, run both Node-RED scenarios from the repository root without Docker or external services.

~~~sh
npm run sites:compare
~~~

| Site | Local code | May 12 local time | BPFO | Lot | Available | Last service |
| --- | --- | --- | --- | --- | --- | --- |
| factory-01 | P-101 | 17:00 (UTC+09) | 90 Hz | LOT-A | 3 | WO-102 |
| factory-02 | B-P07 | 03:00 (UTC−05) | 100 Hz | WEST-01 | 4 | MT-91 |

Both measurements normalize to `2026-05-12T08:00:00.000Z`. In Node-RED run **factory-01 / P-101 impacts** and **factory-02 / B-P07 impacts**. Inspect `siteMapping` for the original code, timestamp and AAS identifier.

The [adapter](blueprints/pump-handover/sites.js) maps the [first site](blueprints/pump-handover/site.json) and [second export](blueprints/pump-handover/factory-02.json) to common records. The second export uses a fixed offset without daylight saving transitions.

Alternatively click **Start MQTT** and publish the two frames.

~~~sh
node blueprints/pump-handover/publish.js P-101 impacts pump-bearing-radial factory-01
node blueprints/pump-handover/publish.js B-P07 impacts pump-bearing-radial factory-02
~~~

In storage mode run `npm run influx:read -- pump-01 factory-02` for the second site. The existing Grafana demo covers the first site only.

### Review possible production impact

**Which orders should an operator check when vibration changes?** Run seven synthetic cases offline. The second command includes event IDs, production intervals, service orders, inventory and follow-up checks.

~~~sh
npm run impact:demo
npm run impact:demo -- --details
~~~

| May 12 UTC | Case | `impact.status` | Review scope |
| --- | --- | --- | --- |
| 08:00 | Pump 01 baseline | `no-finding` | No candidate raised |
| 08:00 | First site P-101 impacts | `review` | PO-501 / LOT-A |
| 08:00 | Second site B-P07 impacts | `review` | JOB-81 / WEST-01 |
| 08:00 | Motor non-drive end impacts | `review` | PO-501 / LOT-A, zero free spares |
| 08:30 | Lot boundary | `review` | PO-501 / LOT-B |
| 09:15 | Gap | `unresolved` | Verify assignment and record coverage |
| 09:45 | Overlap | `ambiguous` | Check both PO-502 / LOT-C and PO-503 / LOT-D |

In **Shift report**, `impact.candidateRuns` lists runs assigned at capture time. Inspect `evidence`, `unknowns` and `checks` together. For P-101, WO-102 was completed and WO-104 was already open. Check the existing order before scheduling another task.

One observation cannot establish fault duration, defective output or a line stop. Inventory reflects the capture time. A null quantity is unknown and zero means no free stock. The example does not issue maintenance or purchase orders.

### Shared identity and units

Compare `semantics.refs` in **Shift report**. Identically named pumps at different sites have different asset references. A replacement changes `installation` while `point` stays fixed. `semantics.asOf` always uses capture time.

See the [bilingual vocabulary and checks](knowledge/README.md) for key scope and units. The first command checks the example against its AAS. The second checks only the common measurement contract.

~~~sh
npm run knowledge:check
npm run knowledge:check -- contracts/measurement.example.json
~~~

### Equipment ontology

**Two bearings can share a specification while remaining distinct parts.** At factory-01, pump part BR-001 and motor drive-end part BR-003 both use BearingA. BR identifiers are synthetic examples.

~~~mermaid
flowchart LR
    P["Measurement point"] -->|observes| S["Position · pump shaft"]
    S -->|position of| A["Asset · pump-01"]
    I["Fit01 · before replacement"] --> S
    J["Fit02 · after replacement"] --> S
    I --> B["Part BR-001"] --> X["Specification BearingA"]
    J --> C["Part BR-004"] --> Y["Specification BearingB"]
~~~

Compare the first two queries immediately before and at replacement. The `position` and `point` stay fixed while the `installation`, `part` and `specification` change. The third query returns BR-005 at the motor non-drive end.

~~~sh
npm run equipment:lookup -- factory-01 pump-01 pump-bearing-radial 2026-05-13T08:59:59.999Z
npm run equipment:lookup -- factory-01 pump-01 pump-bearing-radial 2026-05-13T09:00:00Z
npm run equipment:lookup -- factory-01 motor-01 motor-nde-radial 2026-05-12T08:00:00Z
~~~

See the [equipment ontology and examples](knowledge/equipment/README.md) for RDF sources and validation. In Node-RED, `Shift report.payload.equipment` returns `conflict` for a disagreement with the AAS installation or specification and `unmapped` for an uncovered observation.

### Failure mode ontology

**Which component or asset should be inspected?** The [six failure modes](knowledge/failure/README.md) refer to classes in the [equipment ontology](knowledge/equipment/equipment.ttl).

~~~mermaid
flowchart LR
    F["Vibration finding"] --> B["Outer race · inner race · rolling element · cage"]
    F --> S["Unbalance · misalignment"]
    B -->|at capture| P["Installed bearing"]
    S --> A["Pump or motor"]
    P --> R["Inspection candidate"]
    A --> R
~~~

~~~sh
npm run failure:lookup
npm run failure:lookup -- outer-race
npm run impact:demo -- --details
~~~

Use `failureModes[].findingIndex` to trace a candidate to `findings` in **Shift report**. An `outer-race` finding for pump-01 at factory-01 targets BR-001 before replacement and BR-004 from the replacement instant. Unbalance points to the equipment. Even high confidence requires separate inspection to confirm failure.

The simulated waveform exercises outer-race impacts. The other five mappings are checked with synthetic indicators passed through the analyzer.

### Diagnosis ontology

Run `npm run diagnosis:demo` to compare a baseline with bearing impacts. [Six diagnosis rules](knowledge/diagnosis/README.md) distinguish bearing and shaft findings.

```mermaid
flowchart LR
    A["Measurement event"] --> B["Envelope harmonics"]
    B --> C["BPFO 90 Hz · source finding"]
    C --> D["Suspected outer race fault on BR-001"]
    E["Installed part and applicable mode"] --> D
```

In **Shift report**, follow `diagnosis.hypotheses[].supportedBy` to the evidence and `findingIndex` to the original finding. The baseline returns `no-finding` when the analyzer reports no findings. Fault confirmation requires a separate inspection.

### Maintenance ontology

Run `npm run maintenance:demo` to replay the [sample inspection history](knowledge/maintenance/README.md). The report shows the part change and inspection record when WO-104 closes on May 13 at 09:00 UTC.

```mermaid
flowchart LR
    H["Suspected outer race fault on BR-001"] --> R["Inspection confirms damage on removed bearing"]
    W["WO-104"] --> A["Bearing replacement"]
    A --> R
    A --> P["BR-004 installed"]
```

`maintenanceTrace.reviews` refers to the earlier hypothesis about BR-001. The new bearing retains its own diagnosis.

### Production and material ontology

Run `npm run production:demo` to compare [production runs and spare stock](knowledge/production/README.md) across two sites. This example shows factory-01 on May 12 at 08:00 UTC.

```mermaid
flowchart LR
    M["pump-01 observation"] --> R["MES · RUN-01"]
    R --> O["Production order PO-501"]
    R --> L["LOT-A"]
    M --> P["Installed part BR-001"]
    P --> S["AAS bearing specification A"]
    S --> I["ERP item BRG-A"]
    I --> W["MRO-01 · 8 on hand, 5 reserved, 3 available"]
```

`productionTrace` shows production assignments and inventory at capture time. Overlapping runs remain candidates. Lot quality impact and material issues require separate evidence.

### AAS semantic identifiers and equipment terms

Run `npm run aas:check` to compare six installations across two sites. The [mapping guide](knowledge/aas/README.md) shows how site-specific names resolve to shared concepts.

```mermaid
flowchart LR
    A["factory-01 · InstalledAt"] -->|semanticId| T["Installation time · eq:installedAt"]
    B["factory-02 · MountedOn"] -->|semanticId| T
    T --> C["Select the installation at capture time"]
    C --> D["Read the bearing specification and BPFO order"]
```

Inspect `aasMapping` in **Shift report** for the source names and semantic identifiers. Upgrade the sample `aas.json` and flow together. Missing required semantic identifiers stop the lookup.

### SHACL data validation

Run `npm run shacl:check` offline to verify [required relationships and units](knowledge/shacl/README.md). The check also runs under `npm test`.

```mermaid
flowchart LR
    T["Equipment history and ontologies"] --> V["SHACL validation"]
    J["AAS, measurement and ERP examples"] --> P["Extract values and links"] --> V
    V -->|Pass| OK["Review results"]
    V -->|Violation| E["Inspect the resource, path and constraint"]
```

To check a contributed equipment file, replace the path in `npm run shacl:check -- --equipment knowledge/equipment/example.ttl`. The [failing example](knowledge/shacl/invalid.example.ttl) has a missing component and a removal time before installation.

### Query the knowledge graph

Run `npm run graph:query` to follow the simulated pump observation at 07:30 UTC on May 12 to [production, inventory and diagnostic evidence](knowledge/graph/README.md). The command replays seven Node-RED examples and builds an in-memory RDF graph.

```mermaid
flowchart LR
    E["pump-01 observation"] --> R["RUN-01"] --> L["PO-501 · LOT-A"]
    E --> B["BR-001"] --> S["Bearing specification A"]
    S --> P["Same specification · pump-02, motor-01 drive end"]
    E --> W["MRO-01 · 3 BRG-A available"]
    E --> H["Suspected outer race fault"]
    H -->|From 09:00 UTC next day| V["WO-104 · damage confirmed on removed part"]
```

Run `npm run graph:query -- demo-pump-01-0730 2026-05-13T09:00:00Z` to include inspection results while keeping production and inventory at capture time. Use `npm run graph:query -- overlap` for a case with two candidate lots.

### Field questions and counterexamples

`npm run graph:check` rebuilds the graph from seven simulated events and checks both sides of [ten field questions](knowledge/questions/README.md). Each question describes a decision. The event and review cutoff drive the query.

| Question | Example | Counterexample |
| --- | --- | --- |
| Is the WO-104 inspection visible? | Yes at completion | No one millisecond earlier |
| Can we select a single lot? | No candidates during a gap | Two candidates during an overlap |
| Can we use the stock on hand? | Three of eight available | Both pieces reserved, zero available |

Run `npm run graph:check -- review-boundary --json` for expected and observed answers. You can [suggest a field question](.github/ISSUE_TEMPLATE/field-question.md) without writing code.

### Diagnostic analyzer interface v1.0

Run `npm run analyzer:demo` to pass baseline and impact signals to two adapters using the [shared analyzer contract](contracts/analyzer/README.md).

```mermaid
flowchart LR
    A["Event, point, waveform and context"] --> B["Validate input"]
    B --> C["Vibration rules"]
    B --> D["RMS calculator · demo"]
    C --> E["Validate identity and units"]
    D --> E
    E --> F["Analyzer, version, metrics, findings and warnings"]
```

The pump flow exposes the rule result in `Shift report` under `analyzerResult`. The demo RMS calculator measures signal magnitude only. `unavailable` means the analysis could not run. An empty finding list cannot establish equipment health.

### ML anomaly detection and vibration rules

Run `npm run anomaly:compare` to fit on 40 simulated frames, calibrate on 20 and evaluate on 40 held-out frames. The [comparison](blueprints/pump-handover/anomaly/README.md) labels load changes as normal and isolated shocks as anomalies.

| Analyzer and reference profile | Anomalies detected | False alarms |
| --- | --- | --- |
| Vibration rules | 16 / 24 | 0 / 16 |
| 5-NN · baseline | 24 / 24 | 10 / 16 |
| 5-NN · baseline and load changes | 24 / 24 | 7 / 16 |

Use `npm run anomaly:compare -- --html comparison.html` for an offline report in Korean. The second ML profile is exploratory and reuses the evaluation set after inspecting the first results. Field performance remains untested.

### Read-only evidence API

Run `npm run evidence:serve` to start the [local API](api/evidence/README.md), then open the [event list](http://127.0.0.1:18082/v1/events). The graph contains seven simulated events. Responses exclude raw waveforms.

```mermaid
flowchart LR
    F["Simulated shift reports"] --> G["RDF graph · SHACL checks"]
    G --> A["Local evidence API"]
    A --> L["GET · list events"]
    A --> E["GET · capture-time lot, stock and diagnosis"]
    E --> R["Inspections completed by reviewAsOf"]
```

Compare the same event [at capture](http://127.0.0.1:18082/v1/events/factory-01/publisher/demo-pump-01-0730) and [after inspection](http://127.0.0.1:18082/v1/events/factory-01/publisher/demo-pump-01-0730?reviewAsOf=2026-05-13T09:00:00Z). The second response adds the WO-104 review while keeping LOT-A and the three available spares at capture.

### MCP agent tools

Run `npm run mcp:demo` to start the [MCP server and client](mcp/evidence/README.md) over stdio and call all five read-only tools. The demo uses seven synthetic events and requires no AI account or API key.

```mermaid
flowchart LR
    C["MCP client"] -->|stdio| M["Events · evidence · production · spares · diagnosis and reviews"]
    M -->|default| S["Step 16 evidence service"]
    M -->|api-port| A["Local HTTP API"] --> S
    S --> G["Validated sample graph"]
```

Use `list_events` to select an event and `get_diagnosis_reviews` to compare inspection cutoffs. `get_production_context` and `get_spare_context` return capture-time data. `get_event_evidence` returns the complete evidence record.

## Manufacturing AI agent

The [manufacturing agent](agents/manufacturing/README.md) compares English and Korean questions with labeled examples to select read-only tools. The sample runs locally without a model account or API key.

```mermaid
flowchart LR
    Q["Question"] --> A["Classify topics"] --> S["List observations via MCP"]
    S -->|Several| C["Ask for a selection"]
    S -->|One| T["Diagnosis and maintenance / production / stock"]
    T --> R["Answer with timestamps and sources"]
```

```sh
npm run agent:demo
npm run agent:ask -- "What were the vibration findings, production lot and stock?" --event demo-pump-01-0730
```

At capture, the suspected fault concerned the outer race of BR-001. LOT-A was assigned and three spares were available. Append `--review-as-of 2026-05-13T09:00:00Z` to include the later inspection WO-104 and replacement with BR-004. Add `--json` for per-statement source IDs and tool calls.

## Cited LLM handover draft

Follow the [local inference guide](agents/handover/README.md) to generate a draft for one observation. `npm run handover:demo` previews the template without a model.

```mermaid
flowchart LR
    A["Manufacturing agent"] --> B["Cited facts"]
    B --> C["Local LLM selects highlights"]
    C --> D["Validate references"]
    B --> E["Render facts and footnotes"]
    D --> E --> H["Human review"]
```

The draft separates the suspected outer race fault on BR-001 from the later inspection WO-104. The model selects highlights and a review question. Source quantities and IDs stay attached to each fact.

## Handover evaluation

Follow the [evaluation guide](agents/handover/EVALUATION.md) to compare a rule-based template and an LLM draft at the same observation and inspection cutoff. `npm run handover:evaluate` checks the template alone. Append `-- --model FILE.gguf` for paired evaluation.

```mermaid
flowchart LR
    A["Cases and counterexamples"] --> B["Shared MCP evidence"]
    B --> C["Rule-based template"]
    B --> D["LLM draft"]
    C & D --> E["Check facts, citations and uncertainty"]
    C & D --> F["Randomized human review"]
    F --> G["Review time and verdict"]
```

Human review time stays unmeasured in automatic runs. Use `npm run handover:review` for a separate timed session.

## Python and JavaScript SDKs

Run `npm run evidence:serve` and follow the [local package examples](sdk/README.md) to compare production lots, stock and later inspection outcomes for one observation in either language.

```mermaid
flowchart LR
    P["Python app"] --> PY["Python SDK"]
    J["Node.js app"] --> JS["JavaScript SDK"]
    M["MCP server in HTTP mode"] --> JS
    PY --> API["Read-only evidence API"]
    JS --> API
    API --> G["Synthetic knowledge graph"]
```

`npm run test:sdk` compares both clients using a temporary server it starts automatically.

## Module compatibility

Run `npm run module:check` to try the two-site mapping and JavaScript analyzer. Follow the [contributor guide](modules/README.md) to check your own mapping or Python and JavaScript entry files.

```mermaid
flowchart LR
    M["Site mapping JSON"] --> A["Check site, asset, AAS and point"]
    P["Python or JavaScript analyzer"] --> C["Test v1.0 with baseline and impact signals"]
    A --> R["Per-module results"]
    C --> R
```

Only run trusted analyzers. They execute with your permissions. The checker leaves default site configuration intact and does not deploy modules.

## Blueprint catalog

Open `catalog/index.html` in a browser from a local checkout. Search in English or Korean, filter full blueprints and individual examples by topic and copy their commands. [Search and contribution guide](catalog/README.md)

```sh
npm run catalog -- pump MES --lang en
npm run catalog -- --kind blueprint --lang en
```

## MES and ERP REST adapters

Use `npm run systems:demo` to query temporary HTTP fixtures. At 08:00 UTC, LOT-A is assigned and three units are available. At 09:45 the two assignments overlap and no unreserved units remain.

```mermaid
flowchart LR
    E["Capture time and AAS specification"] --> B["Site asset and item mapping"]
    B --> M["MES read"] --> P["Production lots and candidates"]
    B --> R["ERP read"] --> S["Reservations and available stock"]
    P & S --> H["Handover evidence and impact review"]
```

See [site setup](adapters/mes-erp/README.md) for read-only HTTPS endpoints and refreshing an existing report. The default Node-RED flow retains its synthetic fixtures. Live vendor systems have not been tested.

## Roadmap

**Phase 2 examples are available.** Steps 09-B through 09-D add [measurement metadata v1.0](contracts/README.md) to each report. Step 10 adds InfluxDB storage. Step 10-A reuses the analyzer at both motor ends. Step 11 displays trends and gaps in Grafana. Step 11-A links sample MES runs and lots. Step 11-B checks sample ERP stock and reservations. Step 11-C reconstructs CMMS work orders at capture time. Step 11-D maps asset codes and local times across sites. Step 11-E reports candidates for review and missing evidence. Step 12 defines shared identity, time and unit rules. Step 12-A links equipment, components and installation periods. Step 12-B links failure modes to applicable targets. Step 12-C links observations, methods, evidence and hypotheses. Step 12-D links maintenance actions and inspection outcomes. Step 12-E links production runs and material stock. Step 13 maps AAS semantic identifiers to equipment terms. Step 13-A checks required relationships and units with SHACL. Step 14 adds knowledge graph queries. Step 14-A checks field questions and counterexamples. Step 15 defines a common analyzer interface. Step 15-A compares ML anomaly detection with vibration rules. Step 16 exposes evidence through a read-only API. Step 16-A exposes five read-only MCP tools. Step 17 combines evidence across domains in one agent. Step 18 generates a cited handover draft. Step 18-A evaluates facts, citations and review time. Step 19 provides Python and JavaScript clients. Step 20 checks site mappings and external analyzers. Step 21 adds a searchable catalog. Step 22 adds MES and ERP REST adapters tested on local HTTP fixtures. Next is **23 · Extend the examples to other industries**.

| Phase | Steps | Focus | Acceptance goal |
| --- | --- | --- | --- |
| 1 | [01 – 09](docs/ROADMAP.md#phase-1) | Pump handover | Reproduce a finding and the last eligible work order. |
| 2 | [09-A – 11](docs/ROADMAP.md#phase-2) | Data contracts and reuse | Preserve distinct measurements and reuse the analyzer on a motor. |
| 3 | [11-A – 11-E](docs/ROADMAP.md#phase-3) | Production and inventory | Trace an observation to a production lot and available parts. |
| 4 | [12 – 14-A](docs/ROADMAP.md#phase-4) | Manufacturing knowledge | Validate relationships against questions with known answers. |
| 5 | [15 – 18-A](docs/ROADMAP.md#phase-5) | Analysis and industrial AI | Compare explanations with the rule-based report and source records. |
| 6 | [19 – 24](docs/ROADMAP.md#phase-6) | Developer ecosystem | Let another team add an integration without changing the core. |

[See every step, its acceptance criteria and why the order changed](docs/ROADMAP.md).

### Target architecture · planned

**Which lot was running when vibration increased, and was a replacement part available?** Start with read-only samples from manufacturing execution (MES), enterprise resource planning (ERP) and maintenance management (CMMS) systems. The [step 22 REST adapters](adapters/mes-erp/README.md) run separately. Live vendor validation is pending.

The diagram below shows the initial design. See [graph queries](#query-the-knowledge-graph) for the current offline implementation.

![Pump handover architecture. Solid green arrows show the current flow. Dashed blue arrows show planned field sensing, time series, knowledge graph and AI integrations.](docs/images/architecture.en.png)

Solid green arrows show the working example. Dashed blue arrows show the proposed extensions. Expand the diagram below to see where production and inventory data enter the design.

<details>
<summary>Explore MES, ERP and CMMS connections to the knowledge graph</summary>

```mermaid
flowchart TD
    A["Sensor events + AAS"] --> C["Site mappings and shared identifiers"]
    M["MES · orders and lots"] --> C
    E["ERP · parts and stock"] --> C
    W["CMMS · maintenance"] --> C
    C -->|Measurements| T["InfluxDB · trends"] --> D["Grafana"]
    C --> K["Knowledge graph · linked records"]
    O["Ontologies · equipment, failure, diagnosis"] --> K
    T --> ML["ML · anomaly score"]
    ML --> R
    T --> R["Read-only evidence API"]
    K --> R
    R --> L["Agent + LLM draft"] --> H["Human review"]
    D --> H
    classDef source fill:#e8f1ff,stroke:#4774aa,color:#12375f
    classDef knowledge fill:#dcf6ed,stroke:#168069,color:#08473b
    classDef analysis fill:#f1eaff,stroke:#7653ac,color:#41236b
    class A,M,E,W source
    class O,K,H knowledge
    class ML,L analysis
```

</details>

Ontologies define what equipment, failure, diagnosis and maintenance relationships mean. The graph connects actual records using those definitions. A reviewer checks the evidence behind each proposed explanation.

## First contributions

A [scenario proposal](.github/ISSUE_TEMPLATE/blueprint.md) can be as small as a question, synthetic inputs and an expected answer. No code is required for a proposal. Here are three starting points.

| Interest | First task | Expected result |
| --- | --- | --- |
| Maintenance | Describe a pump without a matching work order | No last service is reported |
| Integration | Supply three deliveries of one MQTT event | One measurement is counted |
| Production | Provide a sample CSV at a lot changeover | The expected lot and the time rule are explicit |

[Contribution guide](CONTRIBUTING.md) · [Blueprint template](blueprints/TEMPLATE.md) · [MIT license](LICENSE)
