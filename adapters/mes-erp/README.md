# MES and ERP REST adapters · MES·ERP 조회 어댑터

[한국어](#한국어) · [Code](index.js) · [Binding](binding.example.json) · [HTTP fixtures](demo.js) · [Tests](../../test/systems.test.js)

Run `npm ci` with Node.js 24+ at the repository root. `npm run systems:demo` starts an ephemeral loopback HTTP server, queries synthetic records and closes it. It ignores external endpoint settings. Run `node --test test/systems.test.js` for the integration checks.

| UTC | MES | ERP available / 가용 수량 |
| --- | --- | --- |
| 08:00 | LOT-A | 3 EA |
| 08:30 | LOT-B | 3 EA |
| 09:15 | unmatched / 배정 공백 | 0 EA |
| 09:45 | ambiguous / LOT-C, LOT-D | 0 EA |

## Connect a site

One [binding](binding.example.json) pairs a canonical site, line, asset and AAS specification with a MES machine and an ERP item in one warehouse. Use separate bindings for additional combinations. Copy the example to a private path and substitute your identifiers. Configure two authorized read-only JSON endpoints. Each URL is a fixed HTTPS path without credentials, query or fragment. HTTP is allowed only on 127.0.0.1 or [::1] for tests. Set the following in the environment or a private `.env.systems` file. Supply tokens through your local secret manager. Omit a token variable if the endpoint does not need bearer authentication.

```dotenv
FB_MES_URL=https://mes.example.invalid/api/runs
FB_ERP_URL=https://erp.example.invalid/api/balances
```

Optional secret variables are `FB_MES_TOKEN` and `FB_ERP_TOKEN`. Use separate read-only credentials. Never include credentials or production responses in contributions.

```sh
npm run systems:lookup -- --binding /private/site.json --at 2026-05-12T17:00:00+09:00
node --env-file=.env.systems adapters/mes-erp/lookup.js --binding /private/site.json --report /private/handover.json
```

The second command accepts the existing pump shift report payload as a JSON object. It checks the observation identity, preserves simulation flags, refreshes production and inventory, rebuilds the production trace and recalculates possible impact. It prints JSON to stdout. It does not write back to business systems, change the original report, update an existing graph or switch the default Node-RED flow to external mode. To enrich a message before `buildHandover` use `await adapter.enrich(msg)`. For a completed report use `await adapter.refreshReport(report)`.

## HTTP contract · 요청과 응답

GET query fields come from the binding plus `at`, the normalized UTC capture instant. Each response must cover one requested scope and explicitly indicate completeness. All rows inherit that scope. The gateway must finish paging and include all active reservations. Missing records do not imply zero stock. Windows include the start and exclude the end. Use explicit time zones. Examples below are minimal synthetic responses.

**MES** · `plant`, `workCenter`, `machine`, `at`

```json
{
  "complete": true, "plant": "P01", "workCenter": "L1", "machine": "P-101",
  "snapshotId": "mes-1", "validFrom": "2026-05-12T07:30:00Z", "validTo": "2026-05-12T08:30:00Z",
  "runs": [
    {"runId":"RUN-01","orderId":"PO-501","lotId":"LOT-A","start":"2026-05-12T07:30:00Z","end":"2026-05-12T08:30:00Z"}
  ]
}
```

**ERP** · `plant`, `warehouse`, `sku`, `at`

```json
{
  "complete": true, "plant": "1000", "warehouse": "MRO-01", "sku": "BRG-A", "unit": "EA",
  "snapshots": [{
    "snapshotId": "stock-1", "validFrom": "2026-05-12T07:30:00Z", "validTo": "2026-05-12T09:00:00Z",
    "onHand": 8, "reservations": [{"reservationId":"hold-1","quantity":5}]
  }]
}
```

Use `createAdapter` in a trusted integration for custom field names. The CLI expects the default shape above. Synchronous `query` and `decode` hooks translate fields independently for each service. Preserve the source scope, time, completeness and identifiers.

```js
const { createAdapter } = require('./adapters/mes-erp');
const adapter = createAdapter({
    binding: require('./adapters/mes-erp/binding.example.json'),
    mes: {
        url: process.env.FB_MES_URL, token: process.env.FB_MES_TOKEN,
        query: ({ machine, ...params }) => ({ ...params, resource: machine }),
        decode: ({ operations, resource, ...data }) => ({ ...data, machine: resource, runs: operations })
    },
    erp: { url: process.env.FB_ERP_URL, token: process.env.FB_ERP_TOKEN }
});
```

Requests use a five-second timeout per system by default and a 1 MiB response limit. Redirects, bad scopes, incomplete pages, malformed data and request failures stop the combined lookup. No automatic sample fallback. The two snapshots share a capture instant but are not an atomic transaction. Only the local HTTP fixtures have been tested. Verify site semantics, historical coverage, access controls and read-only permissions in staging before using field data.

## 한국어

저장소 루트에서 `npm ci` 후 `npm run systems:demo`로 시험하세요. 임시 HTTP 서버가 모의 MES와 ERP 기록을 제공하고 종료됩니다. 이 명령은 외부 시스템 환경 변수를 사용하지 않습니다.

1. [연결 예제](binding.example.json)를 저장소 밖으로 복사하세요. 한 파일에 사업장·라인·설비·AAS 사양 한 조합과 MES 공장·작업장·기계 코드, ERP 공장·창고·품목 코드를 연결합니다.
2. 위 환경 변수 두 개에 조회 전용 HTTPS 경로를 지정하세요. URL에 인증 정보나 쿼리를 넣지 마세요. 인증이 필요하면 `FB_MES_TOKEN`과 `FB_ERP_TOKEN`을 별도로 설정합니다. 인증이 필요 없으면 해당 변수를 생략합니다. 실제 인증 정보와 생산 데이터는 공유하지 마세요.
3. 위 `--at` 명령으로 시간대를 포함한 측정 시각을 지정하거나 `--report`로 펌프 인수인계의 기존 `msg.payload` JSON을 읽습니다. 보고서 모드는 원본과 모의 여부를 유지하면서 생산·재고·생산 근거와 영향 검토를 갱신한 복사본을 출력합니다. 기존 Node-RED 흐름과 지식 그래프는 자동 변경되지 않습니다.
4. 두 서버는 같은 UTC 측정 시각을 받습니다. 위 HTTP 규격에서 구간은 시작 포함, 종료 제외입니다. 각 응답은 요청한 범위만 포함하고 전체 페이지와 유효 예약을 합산할 수 있어야 합니다. `complete`가 참이어야 합니다. ERP는 정수 수량과 EA 단위를 사용합니다. 수량 미확인은 null, 확인된 재고 소진은 0입니다.
5. 필드명이 다르면 위 JavaScript 예제처럼 시스템별 `query`와 `decode`를 구현하세요. CLI는 기본 응답 구조를 사용합니다. 연결 오류, 시간 초과, 응답 1 MiB 초과, 다른 설비·품목, 불완전한 응답이 감지되면 조회를 중단합니다. 모의 데이터로 대신하지 않습니다.

실제 제조사 서버와의 호환성은 아직 확인하지 않았습니다. 현장 적용 전 테스트 환경에서 조회 권한, 과거 기록 보관 범위, 시간대, 예약 처리 기준을 점검하세요. 두 조회가 같은 시각을 기준으로 해도 서로 다른 시스템 간 원자적 일관성은 보장되지 않습니다.
