# Roadmap and design decisions

[README](../README.md) · [한국어](ROADMAP.ko.md) · [Contributing](../CONTRIBUTING.md)

**A site should be able to reuse the same manufacturing question and checks with its own data.** Pump handover is the first example. The scope extends to production, quality, inventory and maintenance decisions.

## Why this order

| Review perspective | Constraint | Decision |
| --- | --- | --- |
| Data architecture | Four scenarios share just two asset and timestamp pairs. MQTT can redeliver a message. | Define event identity, provenance, capture and arrival times, versioning and retry behavior before storage. |
| Reuse | Both pumps assume one bearing position and one input format. | Test a motor with two measurement points at 10-A. Isolate site-specific mappings. |
| Operations | A vibration finding cannot tell a planner when a stop is possible or whether a part is available. | Introduce read-only production orders, maintenance orders and available inventory before AI. |
| Knowledge modeling | A broad vocabulary can outgrow the queries it serves. | Collect questions and counterexamples first. Define equipment, failure, diagnosis and maintenance relationships as needed. |
| Contributors | A maintenance specialist may have a useful counterexample without a runnable flow. | Accept scenarios, mappings, counterexamples, test results and docs independently. |

**Current scope** is documented in the [pump example](../blueprints/pump-handover/README.md) and its [architecture](../blueprints/pump-handover/architecture.md). Steps 01–09 run today. Initial guidance for 09-A and 09-E is available. Steps 09-B through 09-D implement [measurement metadata v1.0](../contracts/README.md). Step 10 adds optional InfluxDB storage. Step 10-A covers both motor ends. Step 11 adds a [Grafana dashboard](../README.md#explore-the-grafana-dashboard). Step 11-A adds [sample MES lookup](../README.md#trace-a-production-lot-in-the-sample-mes). Step 11-B adds [sample ERP stock](../README.md#check-bearing-stock-in-the-sample-erp). Step 11-C adds [CMMS history](../README.md#trace-cmms-work-orders-and-completions). Step 11-D adds [multi-site mapping](../README.md#compare-two-sites-at-the-same-instant). Step 11-E adds [production review](../README.md#review-possible-production-impact). Step 12 defines [shared terms](../knowledge/README.md). Step 12-A adds the [equipment ontology](../knowledge/equipment/README.md). Step 12-B adds [failure modes](../knowledge/failure/README.md). Step 12-C adds [diagnosis traces](../knowledge/diagnosis/README.md). Step 12-D adds [maintenance and inspection records](../knowledge/maintenance/README.md). Step 12-E adds [production and material terms](../knowledge/production/README.md). Step 13 adds [AAS semantic mappings](../knowledge/aas/README.md). Step 13-A adds [SHACL validation](../knowledge/shacl/README.md). Step 14 adds [knowledge graph queries](../knowledge/graph/README.md). Step 14-A validates [field questions and counterexamples](../knowledge/questions/README.md). Step 15 adds the [analyzer interface](../contracts/analyzer/README.md). Step 15-A adds the [ML and rule comparison](../blueprints/pump-handover/anomaly/README.md). Step 16 provides a [read-only evidence API](../api/evidence/README.md). Step 16-A provides [read-only MCP tools](../mcp/evidence/README.md). Step 17 adds the [manufacturing agent](../agents/manufacturing/README.md). Step 18 adds [cited handover drafts](../agents/handover/README.md). Step 18-A provides [handover evaluation](../agents/handover/EVALUATION.md). Step 19 adds [Python and JavaScript SDKs](../sdk/README.md). Step 20 adds [module compatibility checks](../modules/README.md). Step 21 adds the [searchable catalog](../catalog/README.md). Step 22 adds [MES and ERP REST adapters](../adapters/mes-erp/README.md) tested against local HTTP fixtures. Steps 23 onward are proposals in intended order. Feedback is welcome throughout.

<a id="phase-1"></a>

## 1. Pump handover

**Acceptance check** · Baseline and impact scenarios predict 90 Hz for pump-01 and 72 Hz for pump-02. Only impacts produce an outer-race finding. Last service is WO-102 and WO-103 respectively. These checks cover integration with simulated data.

| Step | Work | Status |
| --- | --- | --- |
| 01 | Document the pump architecture | Available |
| 02 | Model two pump shells | Available |
| 03 | Share bearing specifications across installations | Available |
| 04 | Select the active fitting at capture time | Available |
| 05 | Apply the bearing order in Node-RED | Available |
| 06 | Test both pumps and the replacement boundary | Available |
| 07 | Explain the model and adaptation choices | Available |
| 08 | Read the same specification from Eclipse BaSyx | Available |
| 09 | Validate MQTT frames and bypass the simulator | Available |

<a id="phase-2"></a>

## 2. Data contracts and reuse

**Acceptance check** · Keep both distinct signals captured at the same instant. Count three deliveries of one event once. A recording made before a bearing replacement and received afterwards must use the old part. Reuse the analyzer for both motor positions.

| Step | Work | Status |
| --- | --- | --- |
| 09-A | Record the vision and architecture decisions | Documented draft |
| 09-B | Define a versioned event envelope and JSON Schema | Available |
| 09-C | Map site, asset, component and measurement point identifiers | Available |
| 09-D | Specify capture and arrival times, units, provenance, retries and corrections | Available |
| 09-E | Document contribution paths and checks for each type of change | Documented draft |
| 10 | Store and retrieve measurements in InfluxDB | Available |
| 10-A | Add a motor with drive-end and non-drive-end bearings | Available |
| 11 | Show trends, gaps and evidence in Grafana | Available |

<a id="phase-3"></a>

## 3. Production and inventory

**Acceptance check** · Answer the same question at two sites with different codes and time zones. Test lot boundaries, production gaps, overlapping orders and reserved stock. Flag missing or conflicting evidence. A vibration finding alone cannot establish a defect or line stoppage.

| Step | Work | Status |
| --- | --- | --- |
| 11-A | Read sample MES production orders, lots and time intervals | Available |
| 11-B | Read sample ERP items, on-hand stock and reservations | Available |
| 11-C | Map CMMS maintenance orders and completion times separately | Available |
| 11-D | Map two sites with different codes and time zones | Available |
| 11-E | Report potentially affected orders with evidence and unknowns | Available |

<a id="phase-4"></a>

## 4. Manufacturing knowledge

**Acceptance check** · Pair questions about installed parts, lots and diagnostic evidence with expected answers and counterexamples. Detect incompatible units and missing references. Keep suspected faults distinct from faults confirmed by inspection.

| Step | Work | Status |
| --- | --- | --- |
| 12 | Define shared terms for identity, time and units | Available |
| 12-A | Model equipment, components and installation periods | Available |
| 12-B | Define failure modes and applicable components | Available |
| 12-C | Link observations, methods, evidence and hypotheses | Available |
| 12-D | Link maintenance actions and confirmed outcomes | Available |
| 12-E | Model the required production and material terms | Available |
| 13 | Map AAS properties and semantic identifiers to ontology terms | Available |
| 13-A | Check required relationships and units with SHACL | Available |
| 14 | Query linked records through a knowledge graph | Available |
| 14-A | Automate manufacturing questions and counterexamples | Available |

<a id="phase-5"></a>

## 5. Analysis and industrial AI

**Acceptance check** · Compare AI drafts with the rule-based report for the same cases. Track errors and review time. Trace factual claims to source IDs and timestamps, and test whether the model guesses when data is missing. Leave scheduling and purchasing decisions to the reviewer.

| Step | Work | Status |
| --- | --- | --- |
| 15 | Define the diagnostic analyzer interface | Available |
| 15-A | Compare ML anomaly detection with a rule-based baseline | Available |
| 16 | Expose evidence through a read-only API | Available |
| 16-A | Expose selected queries as agent tools via MCP | Available |
| 17 | Test one manufacturing agent across domains | Available |
| 18 | Generate an LLM handover draft with source references | Available |
| 18-A | Evaluate factual errors, missing evidence and review time | Available |

<a id="phase-6"></a>

## 6. Developer ecosystem

**Acceptance check** · An external contributor adds a new site mapping without changing the shared analyzer. Extract SDKs and modules where several integrations need them. Report field evaluation separately from synthetic checks.

| Step | Work | Status |
| --- | --- | --- |
| 19 | Build Python and JavaScript SDKs for recurring use cases | Available |
| 20 | Test third-party module compatibility | Available |
| 21 | Publish a searchable blueprint catalog | Available |
| 22 | Connect MES and ERP via REST adapters | Available · local fixtures only |
| 23 | Extend the examples to other industries | Next |
| 24 | Document field results and limitations with permission | Planned |

## Contributor and field review

Early targets are two of three new users reproducing a result unaided in 15 minutes and one contributor adding a site mapping without changing the analyzer. These are proposed checks and have yet to be measured.

Review the handover now and again after adding production and inventory in phase 3. Ask which missing detail could change a decision. For example, an available standby pump might change the response to the same finding. With permission, turn feedback into synthetic [cases with expected answers and counterexamples](../.github/ISSUE_TEMPLATE/blueprint.md).
