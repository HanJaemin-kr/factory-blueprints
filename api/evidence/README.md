# Read-only evidence API · 읽기 전용 근거 조회 API

[한국어](#한국어) · [MCP tools / 조회 도구](../../mcp/evidence/README.md) · [OpenAPI 3.1](openapi.json) · [Service](service.js) · [Python & JavaScript SDKs](../../sdk/README.md) · [HTTP tests](../../test/evidence.test.js) · [Graph](../../knowledge/graph/README.md)

From the repository root, install dependencies with `npm ci` and run `npm run evidence:serve`. Open [the local event list](http://127.0.0.1:18082/v1/events) while the process is running. Stop with Ctrl+C. Set `EVIDENCE_PORT` to change the port.

The service binds to `127.0.0.1`. It replays seven synthetic frames once, builds a graph and checks it with SHACL before listening. Responses use that in-memory snapshot until restart. This local demo has no authentication or per-site access control. Site filters select data only. Keep it local and use synthetic data. No broker, database or external AI connection is required.

| GET | Purpose / 용도 |
| --- | --- |
| `/health` | Ready state and event count / 준비 상태와 이벤트 수 |
| `/openapi.json` | Machine-readable description / API 명세 |
| `/v1/events` | Event summaries and detail links / 이벤트 목록과 상세 경로 |
| `/v1/events/{siteId}/{idOrigin}/{eventId}` | Evidence and inspection history / 측정 근거와 점검 이력 |

Filter the list with `siteId` and the canonical `assetId`. For example, the second site's local code B-P07 maps to `pump-01`. Follow the returned `href` to preserve the full event identity. `idOrigin` can be `publisher` or `receiver`. The bundled replay uses publisher IDs.

```sh
curl "http://127.0.0.1:18082/v1/events?siteId=factory-02&assetId=pump-01"
curl "http://127.0.0.1:18082/v1/events/factory-01/publisher/demo-pump-01-0730"
curl "http://127.0.0.1:18082/v1/events/factory-01/publisher/demo-pump-01-0730?reviewAsOf=2026-05-13T09:00:00Z"
```

The optional `reviewAsOf` defaults to `capturedAt` and applies only to completed inspections. Use a zoned timestamp at or after capture. Encode the plus sign as `%2B` in positive UTC offsets. The same inspection becomes visible at `2026-05-13T18:00:00%2B09:00`. The capture-time fields remain fixed even when evidence is reviewed later.

- `summary` identifies the event, site, asset and measurement point. `source` gives the installation, bearing source, CMMS snapshot and orders visible at capture.
- `analysis` contains analyzer identity, version, metric values, units and warnings. `hypotheses` links evidence text to the rule, method, target and confidence. Only a matching inspection appears in `hypotheses[].reviews`.
- `production` keeps overlapping assignments as candidates. A lot assignment alone cannot establish quality impact. `stock.available` distinguishes zero from null. `peers` lists other same-site assets fitted with the same specification at capture.

Unsupported or duplicate parameters and invalid times return 400. Missing events and unknown paths return 404. Write methods return 405 with `Allow: GET`. Errors use `error.code` and `error.message`. Run `node --test test/evidence.test.js` to check the HTTP contract and all [field questions](../../knowledge/questions/README.md).

## 한국어

저장소 루트에서 `npm ci` 후 `npm run evidence:serve`를 실행합니다. [이벤트 목록](http://127.0.0.1:18082/v1/events)에서 `href`를 따라가면 사업장, 발행 주체, 이벤트 ID가 모두 지정된 근거를 조회합니다. Ctrl+C로 종료하며 포트는 `EVIDENCE_PORT`로 설정합니다.

시작할 때 모의 신호 7건을 재생하고 SHACL 검증을 통과한 그래프를 메모리에 보관합니다. 데이터를 바꾼 뒤에는 서버를 다시 시작하세요. 이 예제는 로컬 전용이며 별도 인증이나 사업장별 권한 관리가 없습니다. 필터는 조회 조건입니다. 실제 현장 데이터나 외부 공개용으로 사용하지 마세요.

1. [두 번째 사업장의 펌프](http://127.0.0.1:18082/v1/events?siteId=factory-02&assetId=pump-01)는 현장 코드 B-P07에 해당합니다. 목록에는 공통 설비 ID인 `pump-01`을 사용합니다.
2. [측정 당시 조회](http://127.0.0.1:18082/v1/events/factory-01/publisher/demo-pump-01-0730)에서 `analysis.metrics`의 수치와 단위, `hypotheses`의 외륜 이상 의심 근거를 확인합니다. 원시 파형은 반환하지 않습니다.
3. [정비 완료 시각 조회](http://127.0.0.1:18082/v1/events/factory-01/publisher/demo-pump-01-0730?reviewAsOf=2026-05-13T09:00:00Z)에는 `hypotheses[0].reviews`에 WO-104 점검 결과가 추가됩니다. 가설은 의심 상태를 유지합니다. 생산 LOT, 재고, 동일 사양 설비와 `source.ordersAtCapture`는 측정 당시 기준입니다.

`reviewAsOf`는 시간대가 포함된 측정 시각 이후 또는 같은 시각을 사용합니다. 한국 시각의 `+09:00`은 URL에서 `%2B09:00`으로 작성합니다. 잘못된 조건은 400, 없는 기록은 404, 쓰기 요청은 405로 응답합니다. [OpenAPI 명세](openapi.json)와 [회귀 테스트](../../test/evidence.test.js)에서 응답 구조와 예외를 확인할 수 있습니다.
