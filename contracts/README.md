# Measurement metadata v1.0

[한국어](#한국어) · [JSON Schema](measurement.schema.json) · [Example](measurement.example.json) · [Pump flow](../blueprints/pump-handover/README.md)

The [schema](measurement.schema.json) describes `Shift report.payload.measurement`. The incoming MQTT frame carries raw samples. The report keeps their metadata, diagnosis and work order. Existing top-level report fields remain available.

| Question | Rule |
| --- | --- |
| Is this the same observation? | Use `(siteId, idOrigin, eventId)`. Give each new recording its own ID even when timestamps match. The publisher must reuse it for a retry. |
| Where was it captured? | Scope `assetId` by site. The [site mapping](../blueprints/pump-handover/site.json) supplies line, topic prefix and one radial measurement point for this demo. Scope the point by site and asset. |
| What changed at replacement? | `componentId` is the fitting record within the pump's AAS installation history, not a serial number. Fit01 becomes Fit02 on pump-01 at 2026-05-13 09:00 UTC. The point stays fixed. The model is in `bearing.specificationId`. |
| Which time matters? | Use `capturedAt` for component and service history. The flow stamps `receivedAt` at ingress before the AAS request. Both metadata timestamps use UTC with millisecond precision. |
| Which units? | `accelerationUnit` is g. One second of single-axis data requires `sampleCount` to equal `sampleRateHz`. The pump adapter checks this relationship and validates the source timestamp before normalization. Shaft speed is in rpm. |
| Where did it come from? | `inputSource` identifies the transport. `simulated` identifies synthetic data even over MQTT. `bearingSource` in the report identifies local AAS or BaSyx. |

## Delivery and correction rules

- For MQTT v1.0 send `schemaVersion` and `eventId` together. The demo publisher creates a fresh UUID on each invocation. Republish the exact frame to test retries.
- The final report node keeps the last 32 accepted publisher identities and normalized inputs in memory. Exact retries produce no second report. The same identity with changed values raises an error. A failed lookup does not consume the ID. Analysis can run more than once.
- To correct a measurement, send a new ID and set `supersedesEventId` to the earlier publisher ID at the same site. The correction is a separate report with a reference. The flow does not verify the prior record or overwrite history.
- Inject and legacy MQTT frames without either version field or ID use a per-delivery Node-RED ID and `idOrigin: receiver`. They cannot suppress publisher retries. Eviction, restart or another runtime can also allow a repeated report. Persistent deduplication is a storage requirement for step 10.
- Run `npm test` to check the example, generated flow, duplicate delivery, corrections and schema. Run `node blueprints/pump-handover/sync-flow.js` after editing the embedded sources. Reload the updated flow in Node-RED.

## 한국어

`Shift report`의 `measurement`에 측정 시점, 위치, 출처를 기록합니다. MQTT 입력은 기존 파형에 `schemaVersion`과 `eventId`를 함께 추가합니다. 발행기를 새로 실행하면 새 ID가 생깁니다. 재전송 시험은 같은 메시지를 반복 전송하세요.

- **측정 구분** — 사업장, ID 발급 주체, 이벤트 ID의 조합을 사용합니다. 같은 시각의 다른 신호는 각각 새 ID를 사용합니다.
- **위치와 부품** — 설비는 사업장 안에서, 장착 기록과 측정 위치는 해당 설비 안에서 구분합니다. `componentId`는 장착 기록 ID입니다. pump-01에서 베어링을 교체하면 Fit01에서 Fit02로 바뀌며 측정 위치는 유지됩니다.
- **시각과 단위** — 측정 시각을 기준으로 부품과 정비 이력을 조회합니다. 수신 시각은 AAS 조회 전에 별도로 기록합니다. 두 시각은 UTC로 표기합니다. 가속도 단위는 g, 표본 주파수는 Hz, 회전수는 rpm입니다.
- **중복과 정정** — 발행 ID가 있는 최근 32건을 메모리에서 비교합니다. 같은 ID와 내용은 보고서 한 건만 출력하고, 같은 ID로 내용이 달라지면 오류를 냅니다. 정정할 때는 새 ID와 기존 발행 ID를 가리키는 `supersedesEventId`를 보냅니다. 과거 기록은 별도로 검증하거나 삭제하지 않습니다.
- **한계** — 직접 입력과 구형 MQTT 메시지는 수신 측에서 ID를 붙이므로 발행자의 재전송을 구분할 수 없습니다. 재시작하거나 최근 32건을 벗어나면 중복 보고서가 생길 수 있습니다. 영구 저장 시 중복 처리는 10번에서 다룹니다.
