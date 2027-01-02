# Equipment ontology · 장비 온톨로지

[한국어](#한국어) · [OWL vocabulary](equipment.ttl) · [Example individuals](example.ttl) · [Lookup](index.js) · [Tests](../../test/equipment.test.js)

## What was fitted at capture time?

The Turtle vocabulary defines pumps and motors as assets, and bearings as components. A measurement point observes a mounting position on an asset. Each installation links that position to one physical component for a period. Different components can share a specification. The fixture covers two sites, four assets, five positions and six installations. The example part identifiers are synthetic and belong to their sites.

| Site / asset | Position | Installation | Part | Specification | Effective period in UTC |
| --- | --- | --- | --- | --- | --- |
| factory-01 / pump-01 | shaft | Fit01 | BR-001 | A | 2026-04-02 10:00 to 2026-05-13 09:00 |
| factory-01 / pump-01 | shaft | Fit02 | BR-004 | B | From 2026-05-13 09:00 |
| factory-01 / pump-02 | shaft | Fit01 | BR-002 | A | From 2026-04-01 00:00 |
| factory-01 / motor-01 | DE | FitDE | BR-003 | A | From 2026-04-01 00:00 |
| factory-01 / motor-01 | NDE | FitNDE | BR-005 | B | From 2026-04-01 00:00 |
| factory-02 / pump-01 | shaft | Fit01 | BR-001 | B | From 2026-04-01 00:00 |

Run from the repository root after `npm ci --ignore-scripts`.

~~~sh
npm run equipment:lookup -- factory-01 pump-01 pump-bearing-radial 2026-05-13T08:59:59.999Z
npm run equipment:lookup -- factory-01 pump-01 pump-bearing-radial 2026-05-13T09:00:00Z
npm run equipment:lookup -- factory-01 motor-01 motor-nde-radial 2026-05-12T08:00:00Z
~~~

The CLI queries the Turtle fixture by canonical IDs and a zoned instant. It uses `installedAt <= capturedAt < removedAt`. Omitted removal is open-ended in this example. A query with no match exits with a nonzero status.

## Runtime and validation

The [flow builder](../../blueprints/pump-handover/sync-flow.js) uses N3 to parse both Turtle files and embeds the resulting rows. The imported flow needs no RDF service. The report compares the active installation and specification with the local or BaSyx AAS lookup before including a part in `impact.evidence`. A mismatch leaves the part unknown. An absent AAS record still stops the upstream lookup. The equipment fixture is a historical snapshot, so a recorded end date may be later than the capture.

The checker follows explicit types and one direct subclass edge. It checks required links, site scope, interval order and simultaneous occupancy of the same part or position. These are application checks. General OWL reasoning, SHACL and automatic semantic mapping are outside this example. Keep the [AAS fixture](../../blueprints/pump-handover/aas.json) and graph aligned. After edits run `node blueprints/pump-handover/sync-flow.js`, `npm test` and reload the flow.

## 한국어

[온톨로지 정의](equipment.ttl)와 [예제 개체](example.ttl)를 분리했습니다. 측정 위치는 장착 위치를 관측하고, 장착 기록은 특정 기간에 그 위치에 있던 부품을 가리킵니다. 위 표의 BR 번호는 사업장별 가상 부품 ID입니다. 두 공장의 BR-001은 서로 다른 부품입니다. `componentId`는 기존 측정 규격에서 장착 기록을 뜻하므로 부품 번호로 사용하지 않습니다.

[조회 예제](../../docs/GUIDE.ko.md#장비-온톨로지)는 표준 설비 ID와 시간대가 포함된 시각을 받습니다. 장착 시각은 포함하고 탈거 시각은 제외합니다. 탈거 시각이 없으면 유효 기간이 열린 것으로 봅니다. 이력에는 측정 이후의 탈거 시각도 포함될 수 있습니다.

플로우 생성 시 Turtle을 읽어 조회 데이터를 내장합니다. 실행 중에는 AAS의 장착 기록 및 사양과 대조하며 불일치하면 부품을 확정하지 않습니다. AAS 조회 자체가 실패하면 기존 흐름대로 분석이 중단됩니다. 이 예제는 직접 선언한 타입과 한 단계 상위 클래스, 필수 연결, 사업장 범위, 장착 기간 중복을 검사합니다. 전체 OWL 추론이나 SHACL 검증은 수행하지 않습니다.

예제 수정 후 저장소 루트에서 `node blueprints/pump-handover/sync-flow.js`와 `npm test`를 실행하고 최신 플로우를 다시 불러오세요.
