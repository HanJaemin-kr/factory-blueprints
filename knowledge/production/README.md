# Production and materials · 생산·자재 온톨로지

[한국어](#한국어) · [Turtle](production.ttl) · [Report logic](index.js) · [MES](../../blueprints/pump-handover/mes.json) · [ERP](../../blueprints/pump-handover/erp.json) · [Second site](../../blueprints/pump-handover/factory-02.json)

After `npm ci`, run `npm run production:demo` from the repository root. Add `-- --details` to print each `productionTrace` with full identifiers. Eight simulated measurements run locally through Node-RED without a broker or database.

| UTC (2026) | Site / 사업장 | Asset / 설비 | Run context / 생산 배정 | Spare item / 교체용 품목 | Free / 가용 EA |
| --- | --- | --- | --- | --- | --- |
| 05-12 08:00 | factory-01 | pump-01 | PO-501 · LOT-A | BRG-A | 3 |
| 05-12 08:00 | factory-02 | pump-01 | JOB-81 · WEST-01 | SP-77 | 4 |
| 05-12 08:00 | factory-01 | motor-01 NDE | PO-501 · LOT-A | BRG-B | 0 |
| 05-12 08:30 | factory-01 | pump-01 | PO-501 · LOT-B | BRG-A | 3 |
| 05-12 09:15 | factory-01 | pump-01 | unmatched / 배정 없음 | BRG-A | 0 |
| 05-12 09:45 | factory-01 | pump-01 | LOT-C or LOT-D / 후보 | BRG-A | 0 |
| 05-13 09:00 | factory-01 | pump-01 | outside coverage / 조회 범위 밖 | BRG-B | 3 |

The baseline and impact frames at factory-01 share the first row. The simulated MES assigns equipment to time intervals including the start and excluding the end. `matchedRun` holds one assignment. `candidateRuns` keeps overlapping assignments separate. The `impact` field handles production review independently.

The [equipment model](../equipment/README.md) identifies a physical part. The AAS specification links it to a spare SKU. `component.installedBy` references a [completed maintenance action](../maintenance/README.md) only when the part and installation time agree uniquely. A stock reservation supplies no proof of issue to a work order or consumption by a production lot.

`balance.available` equals on-hand minus reserved in EA. Zero means all stock is committed or absent. Over-reservation keeps the counts and leaves availability null. Missing or ambiguous balances leave `balance` null. Check `inventoryStatus` for the reason.

The Turtle `pm:key` annotation defines ordered fields for seven resource types. Every identifier includes the site. Orders, runs and lots include the line. Balances and reservation records include the warehouse, snapshot and item. The flow embeds validated keys and returns JSON with IRI references. After changing mappings, run `node blueprints/pump-handover/sync-flow.js` and `npm test`.

## 한국어

저장소 루트에서 `npm ci` 후 `npm run production:demo`를 실행합니다. `npm run production:demo -- --details`로 보고서별 전체 식별자를 볼 수 있습니다. 외부 서버 없이 모의 신호 8건을 실행합니다. 첫 행은 기준 신호와 충격 신호 두 건에 공통입니다.

- **생산 배정**은 시작 시각을 포함하고 종료 시각을 제외합니다. 단일 배정은 `matchedRun`, 중복 배정은 `candidateRuns`에 남깁니다. 생산 영향 검토는 `impact`에서 별도로 다룹니다.
- **자재 연결**은 실물 부품과 ERP 품목을 AAS 사양으로 연결합니다. 장착 부품과 시각이 정확히 한 건의 정비 조치에 일치하면 `component.installedBy`로 연결합니다. 재고 예약만으로 작업지시 출고나 생산 LOT의 자재 소비를 추정하지 않습니다.
- **가용 재고**는 보유 수량에서 예약 수량을 뺀 값입니다. 0개는 가용 수량이 없다는 뜻입니다. 초과 예약은 수량 근거를 보존하고 가용량을 `null`로 둡니다. 재고 자료가 없거나 중복되면 `balance`가 `null`이며 `inventoryStatus`에서 이유를 확인합니다.
- **식별자**는 사업장을 구분합니다. 생산 작업지시·구간·LOT에는 라인을, 재고와 예약에는 창고·조회 자료 ID·품목을 포함합니다. 규칙 변경 후 `node blueprints/pump-handover/sync-flow.js`와 `npm test`로 흐름을 갱신하고 검증합니다.
