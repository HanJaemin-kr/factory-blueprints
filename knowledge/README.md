# Shared manufacturing terms · 공통 제조 용어

[한국어](#한국어) · [Equipment ontology / 장비 온톨로지](equipment/README.md) · [Failure modes / 고장 유형](failure/README.md) · [Diagnosis / 진단](diagnosis/README.md) · [Maintenance / 정비](maintenance/README.md) · [Production and materials / 생산·자재](production/README.md) · [AAS mapping / 의미 매핑](aas/README.md) · [SHACL validation / 검증](shacl/README.md) · [Knowledge graph / 지식 그래프](graph/README.md) · [Field questions / 현장 질문](questions/README.md) · [Vocabulary](core.json) · [Checks](core.js) · [Measurement contract](../contracts/README.md)

## Identity

The [vocabulary](core.json) defines ordered key fields, time roles and field units in English and Korean. Run `npm run knowledge:check` from the repository root. The [example](../contracts/measurement.example.json) produces six references in `semantics.refs`.

| Reference | Key fields in order | Interpretation |
| --- | --- | --- |
| site | siteId | Plant in this project |
| line | siteId, lineId | Production line within a plant |
| asset | siteId, assetId | Equipment identity survives a line move within the site |
| installation | siteId, assetId, componentId | Fitting record within one asset, separate from the product model |
| point | siteId, assetId, measurementPointId | Sensor position survives a bearing replacement |
| event | siteId, idOrigin, eventId | A publisher retry keeps its ID. A correction gets a new ID |

References use `urn:factory-blueprints:ref:` followed by the kind and colon-separated, individually encoded key values. They are case-sensitive project identifiers. Preserve original AAS identifiers separately. `refs.supersedes` names a prior publisher event at the same site without asserting that the previous report exists. A receiver-generated ID identifies one delivery.

## Time and units

Use `capturedAt` for the equipment and business context, `receivedAt` for ingestion. Both normalized clocks are UTC to milliseconds. A run or fitting applies when `start <= capturedAt < end`. An open fitting can have no end. A completed service counts at `completedAt <= capturedAt`. Delayed delivery cannot move a measurement across a changeover.

At 1,500 rpm the shaft rotates 25 times per second. A dimensionless outer-race order of 3.6 gives 90 Hz. The amplitude ratio is dimensionless too, with a different meaning. Sampling frequency in Hz describes acquisition. The one-second frame requires one sample per Hz. Here `g` denotes acceleration and `EA` denotes individual stock units. A null balance means unknown. No implicit conversion runs.

## Checks

- `npm run knowledge:check -- contracts/measurement.example.json` validates normalized metadata, calendar dates, one-second counts and identity fields. Pass the measurement object alone.
- `npm run knowledge:check -- --pump contracts/measurement.example.json` also checks the local site, line, point and active AAS installation. Change `componentId` to `Fit02` in a copy to reproduce a failure before the replacement.
- `requireUnit(terms, field, unit)` checks an explicitly declared field unit. Numeric fields without a unit label follow the dictionary. A numeric value alone cannot reveal a mislabelled source.
- After changing core definitions, regenerate the flow with `node blueprints/pump-handover/sync-flow.js` and run `npm test`. Preserve key order and scope when extending an existing version.

## 한국어

[한영 용어 사전](core.json)의 키 순서대로 사업장, 라인, 설비, 장착 기록, 측정 위치, 이벤트를 식별합니다. 각 키 값을 따로 인코딩하므로 값 안의 콜론과 구분자가 섞이지 않습니다. 프로젝트 내부 참조와 AAS 원본 식별자를 함께 보존합니다.

- 두 사업장의 `pump-01`은 서로 다른 설비입니다. 한 설비에서 베어링을 교체하면 장착 기록만 바뀌고 측정 위치는 유지됩니다.
- 같은 시각에 서로 다른 신호가 올 수 있어 이벤트는 사업장·발급 주체·이벤트 ID로 구분합니다. 정정 이벤트의 `refs.supersedes`는 이전 이벤트를 가리키며 이전 기록의 존재 여부는 별도 확인이 필요합니다.
- 측정 시각 `capturedAt`을 기준으로 작업과 장착 구간의 시작은 포함하고 종료는 제외합니다. 정비는 완료 시각부터 반영합니다. `receivedAt`은 수신 시각입니다.
- 1,500 rpm은 초당 25회전입니다. 외륜 차수 3.6을 곱하면 예상 주파수는 90 Hz입니다. 진폭비와 외륜 차수는 둘 다 무차원이지만 용도가 다릅니다. `g`는 가속도, `EA`는 재고 낱개입니다. 단위는 자동 변환하지 않습니다.
- `npm run knowledge:check -- contracts/measurement.example.json`은 측정 메타데이터만 검사합니다. `--pump`를 파일 경로 앞에 넣으면 예제 사업장과 측정 시점의 AAS 장착 기록도 대조합니다. 예제 사본에서 `componentId`를 `Fit02`로 바꾸면 교체 전 시각과 맞지 않아 실패합니다.
- `requireUnit`은 명시된 단위를 검사합니다. 숫자만 입력되는 항목은 사전의 단위를 따르며 원본 숫자가 잘못된 단위로 기록됐는지는 자동 판별할 수 없습니다.
