# Factory Blueprints

[한국어](README.ko.md) · [Run locally](#run-locally) · [Roadmap](#roadmap) · [First contributions](#first-contributions)

**Can the same manufacturing question be answered at two different sites?** Factory Blueprints shares runnable examples, sample data, design decisions and tests so teams can reuse manufacturing knowledge across plants.

The first example covers pump handover. Our goal is to connect equipment, production and inventory records through Asset Administration Shells (AAS) and ontologies, then give developers common interfaces for diagnostics and industrial AI.

![Factory vision linking pump assets through AAS, the MES production line, ERP inventory, CMMS maintenance and an AI-assisted control room.](docs/images/factory-overview.png)

*Factory vision · Connect asset specifications (AAS), production orders (MES), inventory (ERP) and maintenance records (CMMS) so AI can help operators review decisions.*

## Pump handover

**Steps 01 through 11-C run today.** Which bearing was fitted when vibration increased, and what maintenance had already been completed?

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
    W --> P["Sample MES · production order and lot"] --> I2["Sample ERP · check replacement stock"] --> D["Shift report · Debug"]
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

Check **Shift report** for `inputSource: mqtt` and `simulated: true`. The example publisher sends synthetic waveforms. Click **Stop MQTT** to disconnect. All eight scenario buttons work with the broker off. [Message format and local broker settings](blueprints/pump-handover/README.md#mqtt-input).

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

## Roadmap

**Phase 2 examples are available.** Steps 09-B through 09-D add [measurement metadata v1.0](contracts/README.md) to each report. Step 10 adds InfluxDB storage. Step 10-A reuses the analyzer at both motor ends. Step 11 displays trends and gaps in Grafana. Step 11-A links sample MES runs and lots. Step 11-B checks sample ERP stock and reservations. Step 11-C reconstructs CMMS work orders at capture time. Next is **11-D · Map two sites with different asset codes and time zones**.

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

**Which lot was running when vibration increased, and was a replacement part available?** Start with read-only samples from manufacturing execution (MES), enterprise resource planning (ERP) and maintenance management (CMMS) systems. Connections to live MES and ERP systems come later at step 22.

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
