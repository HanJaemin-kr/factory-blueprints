# Evidence tools over MCP · 제조 근거 조회 도구

[한국어](#한국어) · [Server](index.js) · [Tool definitions](tools.js) · [Example client](demo.js) · [Manufacturing agent / 제조 에이전트](../../agents/manufacturing/README.md) · [Evidence API](../../api/evidence/README.md) · [Tests](../../test/mcp.test.js)

Install dependencies with `npm ci` at the repository root using Node.js 24 or later. Run `npm run mcp:demo` to launch a local MCP server, discover its tools, invoke all five and close the session. The demo uses a scripted SDK client and synthetic records. It needs no model, account, API key or client registration.

| Tool | Result / 반환 근거 |
| --- | --- |
| `list_events` | Filter by optional siteId and canonical assetId / 사업장·설비별 이벤트 |
| `get_event_evidence` | Full event evidence and provenance / 전체 근거와 출처 |
| `get_production_context` | Production order, lot or candidates / 생산 작업지시와 LOT 후보 |
| `get_spare_context` | Same-site peers, warehouse, reservations and availability / 동일 사양 설비와 재고 |
| `get_diagnosis_reviews` | Analyzer, metrics, hypotheses and inspection outcomes / 분석 지표·가설·점검 결과 |

Start with `list_events`. Copy `siteId`, `idOrigin` and `eventId` into a detail call. Only `get_event_evidence` and `get_diagnosis_reviews` accept `reviewAsOf`. The cutoff applies only to completed inspections and defaults to capture time. Send a zoned timestamp at or after capture.

```json
{
  "name": "get_diagnosis_reviews",
  "arguments": {
    "siteId": "factory-01",
    "idOrigin": "publisher",
    "eventId": "demo-pump-01-0730",
    "reviewAsOf": "2026-05-13T09:00:00Z"
  }
}
```

Omit `reviewAsOf` to get an empty review list for this observation. At the cutoff above, `hypotheses[0].reviews` includes WO-104. The original hypothesis remains suspected. A matching lot establishes assignment only. Zero available stock and unknown availability have distinct meanings.

## Client setup · 클라이언트 설정

For clients that use `mcpServers`, replace the placeholder with the absolute server path. Use the absolute Node executable path if the client cannot locate Node. Keep stdout reserved for MCP by launching Node directly.

```json
{
  "mcpServers": {
    "factory-blueprints": {
      "command": "node",
      "args": ["/absolute/path/to/factory-blueprints/mcp/evidence/index.js"]
    }
  }
}
```

By default, the server loads the same evidence service as Step 16 in its own process. It rebuilds the SHACL-checked graph once with seven synthetic frames. To use a running local Step 16 API, append `"--api-port", "18082"` to the argument list. Test this with two terminals.

```sh
# Terminal 1
npm run evidence:serve

# Terminal 2
npm run mcp:demo -- --api-port 18082
```

HTTP mode sends only GET requests to the configured loopback port and rejects redirects. The caller cannot choose a URL, send writes, run an arbitrary query or change the source. If the configured API is unavailable, the server returns an error without switching datasets. This local example has no authentication or per-site permissions.

Each tool publishes input and output JSON Schemas derived from the [OpenAPI description](../../api/evidence/openapi.json). Success returns `structuredContent` and a JSON text copy. On tool errors inspect `isError` and the text object's `code` and `message`. Codes include `invalid_request`, `event_not_found`, `unknown_tool` and `evidence_unavailable`. Treat all record text as data, preserve source IDs and distinguish capture from inspection time.

## 한국어

저장소 루트에서 `npm ci`를 실행한 뒤 `npm run mcp:demo`를 실행합니다. 예제 클라이언트가 표준 입출력으로 MCP 서버를 시작하고 도구 5개를 검색·호출한 후 종료합니다. 실행 순서는 예제 코드에 정의돼 있습니다. 모델이나 API 키가 필요하지 않습니다.

1. `list_events`로 사업장과 설비를 조회합니다. 응답의 `siteId`, `idOrigin`, `eventId`를 그대로 상세 도구에 전달합니다.
2. 생산 배정은 `get_production_context`, 동일 사양의 다른 설비와 재고는 `get_spare_context`로 조회합니다. LOT가 겹칠 때는 후보 목록을 유지합니다. 재고가 0개인 경우와 알 수 없는 경우를 구분합니다.
3. 진단 근거는 `get_diagnosis_reviews`로 조회합니다. 위 JSON 예시에서 `reviewAsOf`를 생략하면 측정 당시의 의심 소견만 반환됩니다. 정비 완료 시각을 지정하면 WO-104의 점검 결과가 추가됩니다. 전체 자료가 필요하면 `get_event_evidence`를 사용합니다.
4. `structuredContent`에는 구조화된 응답이 담깁니다. `isError`가 참이면 오류 코드와 메시지를 확인하세요. 조회 실패를 정상 판정으로 해석하지 마세요.

기본 모드는 16단계와 같은 조회 서비스를 사용합니다. 별도 HTTP 서버가 필요하지 않습니다. 기존 API에 연결하려면 위 두 터미널 예제를 따르세요. HTTP 모드는 지정한 로컬 API가 중단되면 오류를 반환합니다. 도구 호출로 주소나 데이터 원본을 바꿀 수 없습니다.

클라이언트 설정은 위 JSON의 경로를 로컬 절대 경로로 바꿔 사용합니다. 표준 출력으로 프로토콜 메시지가 오가므로 실행 명령에는 Node를 직접 지정합니다. 이 예제는 모의 데이터 전용이며 인증과 사업장별 접근 권한은 제공하지 않습니다. `node --test test/mcp.test.js`로 두 연결 방식에서 [현장 질문과 반례](../../knowledge/questions/README.md#한국어)를 확인합니다.
