# Factory Blueprints

[한국어](README.ko.md) · [Run locally](#run-locally) · [Limits](#limits) · [Step-by-step guide](docs/GUIDE.md) · [Roadmap](#roadmap)

**When vibration rose on a pump, which bearing was fitted, which lot was running and was a spare available?**

Those answers sit in different systems and change over time. Factory Blueprints joins equipment (AAS), production (MES), stock (ERP) and maintenance (CMMS) records **as they stood at the moment of measurement**, and keeps the source of every statement.

![Motor-driven pump with an amber vibration sensor on the bearing housing and an enlarged cutaway of the ball bearing supporting the shaft.](docs/images/pump-assembly.png)

Ask the sample data:

```sh
npm run agent:ask -- "Vibration findings, production lot and stock?" --event demo-pump-01-0730
```

```text
Vibration findings, production lot and stock?
Simulated · factory-01 · pump-01 · pump-bearing-radial · 2026-05-12T07:30:00.000Z · demo-pump-01-0730
Review cutoff 2026-05-12T07:30:00.000Z
- Installed at capture: BR-001.
- Suspected OuterRace on BR-001 · BPFO 90 Hz
- No linked inspection by the review cutoff.
- Orders at capture · WO-105 (open), WO-102 (completed), WO-101 (completed)
- Assigned production · PO-501 / LOT-A
- MRO-01 · BRG-A · on hand 8, reserved 5, available 3 EA
- Other same-site assets · pump-02 (Fit01), motor-01 (FitDE)
Assignment alone does not establish quality impact or downtime.
MCP · list_events → get_event_evidence
```

Add `--review-as-of 2026-05-13T09:00:00Z` and the later inspection WO-104 appears, while the lot and stock stay as they were at capture.

## Run locally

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

## Limits

- **All data is synthetic.** Diagnostic accuracy on real equipment has not been evaluated.
- MES and ERP adapters were tested against local HTTP fixtures only. Live vendor systems are untested.
- The question agent matches wording against [example phrases](agents/manufacturing/intents.json). It is not an LLM and will miss unfamiliar phrasing.
- The optional local LLM only picks highlights for the [handover draft](agents/handover/README.md). Templates write every statement.
- A finding is a prompt to inspect. It does not establish a fault, a defective lot or a line stop.

## What is inside

| To explore | Command | Guide |
| --- | --- | --- |
| Production impact of a finding | `npm run impact:demo` | [Impact review](docs/GUIDE.md#review-possible-production-impact) |
| Two sites with different codes and time zones | `npm run sites:compare` | [Two sites](docs/GUIDE.md#compare-two-sites-at-the-same-instant) |
| Relationships in the knowledge graph | `npm run graph:query` | [Graph](knowledge/graph/README.md) |
| Vibration rules against ML novelty detection | `npm run anomaly:compare` | [Comparison](blueprints/pump-handover/anomaly/README.md) |
| Read-only tools for AI agents | `npm run mcp:demo` | [MCP](mcp/evidence/README.md) |
| MES and ERP REST adapters | `npm run systems:demo` | [Adapters](adapters/mes-erp/README.md) |

MQTT, BaSyx, InfluxDB and Grafana are optional. See the [step-by-step guide](docs/GUIDE.md) or search the [catalog](catalog/README.md).

## Roadmap

Steps 01 through 22 run today. Next is **23 · Extend the examples to other industries**.

| Phase | Steps | Focus | Acceptance goal |
| --- | --- | --- | --- |
| 1 | [01 – 09](docs/ROADMAP.md#phase-1) | Pump handover | Reproduce a finding and the last eligible work order. |
| 2 | [09-A – 11](docs/ROADMAP.md#phase-2) | Data contracts and reuse | Preserve distinct measurements and reuse the analyzer on a motor. |
| 3 | [11-A – 11-E](docs/ROADMAP.md#phase-3) | Production and inventory | Trace an observation to a production lot and available parts. |
| 4 | [12 – 14-A](docs/ROADMAP.md#phase-4) | Manufacturing knowledge | Validate relationships against questions with known answers. |
| 5 | [15 – 18-A](docs/ROADMAP.md#phase-5) | Analysis and industrial AI | Compare explanations with the rule-based report and source records. |
| 6 | [19 – 24](docs/ROADMAP.md#phase-6) | Developer ecosystem | Let another team add an integration without changing the core. |

[See every step, its acceptance criteria and why the order changed](docs/ROADMAP.md).

## First contributions

A [scenario proposal](.github/ISSUE_TEMPLATE/blueprint.md) can be as small as a question, synthetic inputs and an expected answer. No code is required for a proposal. Here are three starting points.

| Interest | First task | Expected result |
| --- | --- | --- |
| Maintenance | Describe a pump without a matching work order | No last service is reported |
| Integration | Supply three deliveries of one MQTT event | One measurement is counted |
| Production | Provide a sample CSV at a lot changeover | The expected lot and the time rule are explicit |

[Contribution guide](CONTRIBUTING.md) · [Blueprint template](blueprints/TEMPLATE.md) · [MIT license](LICENSE)
