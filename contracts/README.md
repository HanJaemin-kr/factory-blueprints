# Measurement metadata v1.0

[한국어](#한국어) · [Analyzer interface / 분석기 규격](analyzer/README.md) · [JSON Schema](measurement.schema.json) · [Example](measurement.example.json) · [Pump flow](../blueprints/pump-handover/README.md)

The [schema](measurement.schema.json) describes `Shift report.payload.measurement`. The incoming MQTT frame carries raw samples. The report keeps their metadata, diagnosis and work order. Existing top-level report fields remain available.

| Question | Rule |
| --- | --- |
| Is this the same observation? | Use `(siteId, idOrigin, eventId)`. Give each new recording its own ID even when timestamps match. The publisher must reuse it for a retry. |
| Where was it captured? | Scope `assetId` by site. The [site mapping](../blueprints/pump-handover/site.json) supplies line, topic prefix and asset-specific points. Pump frames may omit the single point. Motor frames require measurementPointId (motor-de-radial or motor-nde-radial). Switching motor points requires a new event ID. Scope the point by site and asset. |
| What changed at replacement? | `componentId` is the fitting record within the pump's AAS installation history, not a serial number. Fit01 becomes Fit02 on pump-01 at 2026-05-13 09:00 UTC. The point stays fixed. The model is in `bearing.specificationId`. |
| Which time matters? | Use `capturedAt` for component and service history. The flow stamps `receivedAt` at ingress before the AAS request. Both metadata timestamps use UTC with millisecond precision. |
| Which units? | `accelerationUnit` is g. One second of single-axis data requires `sampleCount` to equal `sampleRateHz`. The pump adapter checks this relationship and validates the source timestamp before normalization. Shaft speed is in rpm. |
| Where did it come from? | `inputSource` identifies the transport. `simulated` identifies synthetic data even over MQTT. `bearingSource` in the report identifies local AAS or BaSyx. |

[Shared terms and validation · 공통 용어와 검증](../knowledge/README.md) apply to normalized metadata. The report carries references in a separate `semantics` object.

## Delivery and correction rules

- For MQTT v1.0 send `schemaVersion` and `eventId` together. The demo publisher creates a fresh UUID on each invocation. Republish the exact frame to test retries.
- The final report node keeps the last 32 accepted publisher identities and normalized inputs in memory. Exact retries produce no second report. The same identity with changed values raises an error. A failed lookup does not consume the ID. Analysis can run more than once.
- To correct a measurement, send a new ID and set `supersedesEventId` to the earlier publisher ID at the same site. The correction is a separate report with a reference. The flow does not verify the prior record or overwrite history.
- Inject and legacy MQTT frames without either version field or ID use a per-delivery Node-RED ID and `idOrigin: receiver`. They cannot suppress publisher retries. Eviction, restart or another runtime can also allow a repeated report. In storage mode the database replaces the in-memory cache.
- **Step 10** uses InfluxDB 2.7 with one writer per demo bucket. The writer checks site, origin and event ID across all supported capture times (1970 through 2261 UTC). It compares a SHA-256 digest of the normalized publisher frame, ignores retries and rejects conflicts. A correction retains both reports. The check and write are separate requests. Multiple writers can race.
- The point timestamp is capture time. Fields include rpm, available BPFO metrics and the JSON report without raw samples. The event tag preserves simultaneous observations but increases series cardinality. Use this design for small fixtures. No durable retry queue is provided.
- Run `npm test` to check the example, generated flow, duplicate delivery, corrections and schema. Run `node blueprints/pump-handover/sync-flow.js` after editing the embedded sources. Reload the updated flow in Node-RED.

## 한국어

`Shift report`의 `measurement`에 측정 시점, 위치, 출처를 기록합니다. MQTT 입력은 기존 파형에 `schemaVersion`과 `eventId`를 함께 추가합니다. 발행기를 새로 실행하면 새 ID가 생깁니다. 재전송 시험은 같은 메시지를 반복 전송하세요.

- **측정 구분** — 사업장, ID 발급 주체, 이벤트 ID의 조합을 사용합니다. 같은 시각의 다른 신호는 각각 새 ID를 사용합니다.
- **위치와 부품** — 설비는 사업장 안에서, 장착 기록과 측정 위치는 해당 설비 안에서 구분합니다. 펌프는 측정 위치가 하나라서 입력 시 생략할 수 있습니다. 모터는 measurementPointId에 motor-de-radial 또는 motor-nde-radial을 지정하며 위치별로 다른 이벤트 ID를 사용합니다. `componentId`는 장착 기록 ID입니다. pump-01에서 베어링을 교체하면 Fit01에서 Fit02로 바뀌며 측정 위치는 유지됩니다.
- **시각과 단위** — 측정 시각을 기준으로 부품과 정비 이력을 조회합니다. 수신 시각은 AAS 조회 전에 별도로 기록합니다. 두 시각은 UTC로 표기합니다. 가속도 단위는 g, 표본 주파수는 Hz, 회전수는 rpm입니다.
- **중복과 정정** — 발행 ID가 있는 최근 32건을 메모리에서 비교합니다. 같은 ID와 내용은 보고서 한 건만 출력하고, 같은 ID로 내용이 달라지면 오류를 냅니다. 정정할 때는 새 ID와 기존 발행 ID를 가리키는 `supersedesEventId`를 보냅니다. 과거 기록은 별도로 검증하거나 삭제하지 않습니다.
- **한계** — 직접 입력과 구형 MQTT 메시지는 수신 측에서 ID를 붙이므로 발행자의 재전송을 구분할 수 없습니다. 재시작하거나 최근 32건을 벗어나면 중복 보고서가 생길 수 있습니다. 저장 모드에서는 메모리 캐시 대신 DB로 중복을 판단합니다.
- **10번 저장 규칙** — InfluxDB 2.7 예제에서 버킷당 한 프로세스가 순차적으로 기록합니다. 측정 시각이 UTC 1970~2261년인 기록 전체에서 현장·ID 발급 주체·이벤트 ID로 조회합니다. 정규화한 발행 메시지의 SHA-256 값이 같으면 건너뛰고 다르면 오류를 냅니다. 정정은 새 ID로 원본과 함께 보존합니다. 조회와 쓰기가 분리돼 있어 여러 프로세스가 동시에 쓰면 중복 방지를 보장할 수 없습니다.
- 측정 시각을 기준으로 회전수, 계산 가능한 BPFO 지표와 원시 파형을 제외한 JSON 보고서를 저장합니다. 이벤트 ID 태그로 동시 측정을 구분하므로 이벤트마다 시계열이 늘어납니다. 소규모 예제용이며 실패한 쓰기를 자동으로 재처리하는 대기열은 없습니다.
