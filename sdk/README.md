# Factory Blueprints SDKs · 제조 근거 조회 SDK

[한국어](#한국어) · [HTTP API](../api/evidence/README.md) · [OpenAPI](../api/evidence/openapi.json) · [Contract test](test.js)

Run `npm ci` and `npm run evidence:serve` in the repository root. Leave the synthetic API running in that terminal. Install either local package in your own project using the path to this checkout. No registry publication or third-party runtime dependencies are required for these clients.

## Python 3.8+

```sh
python -m pip install /path/to/factory-blueprints/sdk/python
```

```python
from factory_blueprints import EvidenceClient

client = EvidenceClient()
rows = client.list_events(site_id="factory-01", asset_id="pump-01")
event = next(row for row in rows if row["eventId"] == "demo-pump-01-0730")
before = client.get_evidence(event)
after = client.get_evidence(event, review_as_of="2026-05-13T18:00:00+09:00")
print(before["production"]["match"]["lot"], before["stock"]["available"])
print(after["hypotheses"][0]["reviews"][0]["workOrder"])
```

## JavaScript · Node.js 24+

```sh
npm install /path/to/factory-blueprints/sdk/javascript
```

```js
const { EvidenceClient } = require('factory-blueprints');

async function main() {
    const client = new EvidenceClient();
    const rows = await client.listEvents({ siteId: 'factory-01', assetId: 'pump-01' });
    const event = rows.find(row => row.eventId === 'demo-pump-01-0730');
    const before = await client.getEvidence(event);
    const after = await client.getEvidence(event, { reviewAsOf: '2026-05-13T18:00:00+09:00' });
    console.log(before.production.match.lot, before.stock.available);
    console.log(after.hypotheses[0].reviews[0].workOrder);
}

main().catch(error => { console.error(error.code, error.message); process.exitCode = 1; });
```

Both examples select the same event. Expect a lot ID ending in `LOT-A`, three available units and a later inspection linked to `WO-104`. The sample has a unique match. In general check `production.status` before reading `match` and handle empty hypotheses and reviews. Unknown stock is null, while zero is a known count.

Both clients expose `health()` and return the original camelCase JSON fields. Pass the complete summary to preserve site, ID origin and event identity. Only the inspection cutoff changes. Always supply a time zone. Use `EvidenceClient(port=18083)` or `new EvidenceClient({ port: 18083 })` if the local server port changes. Requests use GET on 127.0.0.1 with a five-second timeout and no redirect following. The sample API has no authentication. Use synthetic data only.

## 한국어

저장소 루트에서 `npm ci` 후 `npm run evidence:serve`로 모의 API를 실행합니다. 다른 프로젝트에서 위 설치 명령의 경로를 실제 저장소 경로로 바꾸고 Python 또는 JavaScript 예제를 실행하세요. 두 패키지는 로컬 설치용이며 별도 런타임 라이브러리가 필요 없습니다.

`health()`로 서버 상태를 확인하고 목록에서 얻은 측정 객체 전체를 상세 조회에 넘기세요. 사업장·ID 발급 주체·이벤트 ID가 함께 유지됩니다. 결과 필드명은 두 언어 모두 API의 camelCase를 따릅니다. 기본 포트는 18082입니다. 변경 시 Python은 `EvidenceClient(port=18083)`, JavaScript는 `new EvidenceClient({ port: 18083 })`를 씁니다. 인증 없는 로컬 모의 API 전용입니다.

예제는 측정 당시 LOT-A와 가용 재고 3개를 조회합니다. 시간대가 포함된 점검 기준 시각을 다음 날로 지정하면 WO-104가 표시됩니다. 생산 배정이 없거나 겹치면 `production.match`가 null일 수 있습니다. 가설과 점검 목록은 비어 있을 수 있고, 가용 재고 0개와 수량 미확인(null)은 구분해야 합니다.

## EvidenceError

| code | Meaning | 의미 |
| --- | --- | --- |
| invalid_request | Check identifiers and cutoff | 식별자·시각 확인 |
| event_not_found | No matching event identity | 해당 측정 없음 |
| invalid_response | Invalid structure, identity or review window | 응답 구조·식별자·점검 시각 불일치 |
| evidence_unavailable | Connection or service failure | 연결 또는 서버 오류 |

Run `npm run test:sdk` from the repository root with Node.js and Python installed. It starts and closes a temporary API automatically. Set `PYTHON` to select the interpreter.

저장소 루트에서 `npm run test:sdk`를 실행하면 임시 API가 자동으로 시작·종료됩니다. Python 실행 파일은 환경 변수 `PYTHON`으로 지정할 수 있습니다.
