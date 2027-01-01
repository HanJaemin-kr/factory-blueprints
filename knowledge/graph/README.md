# Knowledge graph · 지식 그래프

[한국어](#한국어) · [Evidence API / 근거 조회 API](../../api/evidence/README.md) · [RDF builder](build.js) · [Query logic](query.js) · [Field questions / 현장 질문](../questions/README.md) · [Graph shapes](../shacl/graph.ttl) · [Tests](../../test/graph.test.js)

After `npm ci`, run these commands from the repository root. The first lists the simulated events. The next two compare a diagnosis at capture and after an inspection.

```sh
npm run graph:query -- --list
npm run graph:query
npm run graph:query -- demo-pump-01-0730 2026-05-13T09:00:00Z
npm run graph:query -- overlap
```

| Event ID | Question / 질문 | Expected result / 예제 결과 |
| --- | --- | --- |
| `demo-pump-01-0730` | Production assignment / 생산 배정 | PO-501 · LOT-A |
| `demo-pump-01-0730` | Other assets using the same specification / 같은 사양을 쓰는 다른 설비 | pump-02 · motor-01 DE |
| `demo-pump-01-0730` | Available spare / 가용 예비품 | MRO-01 · BRG-A · 8 − 5 = 3 EA |
| `demo-pump-01-0730` | Inspection as of 2026-05-13 09:00 UTC / 정비 완료 시점 | WO-104 · Confirmed · BR-001 → BR-004 |
| `west` | Second site / 두 번째 사업장 | WEST-01 · SP-77 · 4 EA |
| `motor-nde` | Non-drive end / 모터 반구동측 | BRG-B · 0 EA |
| `lot-change` | At a lot boundary / LOT 전환 | LOT-B |
| `gap` | Within coverage, no assignment / 배정 공백 | unmatched |
| `overlap` | Concurrent assignments / 중복 배정 | LOT-C, LOT-D · ambiguous |
| `demo-completed` | Replacement / 교체 직후 | BR-004 · outside-coverage · no-finding |

The CLI accepts an event ID and an optional zoned review cutoff. The cutoff defaults to capture time and cannot precede it. Only the review window changes. An inspection references a specific hypothesis through `mt:reviews`. The original diagnosis stays suspected. A matching lot shows temporal assignment. Quality impact, downtime and material issue require separate evidence.

The offline replay passes synthetic frames through the Node-RED sensor validation node. The graph combines Shift reports with the sample ontologies, installation history, AAS specifications and ERP catalog. It runs [SHACL](../shacl/README.md) before querying. The CLI rebuilds the dataset each run without a broker, database or external AI service. Coverage is limited to the bundled examples.

## Export and reuse · 내보내기와 재사용

```sh
node knowledge/graph --turtle > graph.ttl
```

This writes the **full** graph, including later maintenance, to a local file. Choose a fresh filename. For a time-scoped answer use the event query. To query a saved RDF store in Node.js, pass the full event IRI and an optional review time.

```js
const fs = require('node:fs');
const { Parser, Store } = require('n3');
const { query } = require('./knowledge/graph');
const data = new Store(new Parser().parse(fs.readFileSync('graph.ttl', 'utf8')));
const event = 'urn:factory-blueprints:ref:event:factory-01:publisher:demo-pump-01-0730';
console.log(query(data, event, '2026-05-13T09:00:00Z'));
```

## 한국어

루트에서 `npm ci` 후 위 명령을 실행합니다. `--list`는 이벤트 목록을 보여줍니다. 이벤트 ID 뒤에 시간대가 포함된 조회 시각을 입력하면 그때까지 완료된 점검을 확인할 수 있습니다. 기본값은 측정 시각이며 그보다 이른 시각은 거부합니다.

- `production`은 측정 당시의 생산 배정입니다. 구간이 겹치면 `match`는 비워 두고 `candidates`에 후보를 남깁니다. LOT 품질 영향과 설비 정지는 별도 확인이 필요합니다.
- `peers`는 같은 사업장에서 측정 당시 동일 사양의 부품을 장착한 다른 설비입니다. 장착 시작은 포함하고 탈거 시각은 제외합니다.
- `stock`은 측정 당시 창고의 보유·예약·가용 수량입니다. 가용 0개와 조회 불가(`null`)를 구분합니다.
- `hypotheses[].reviews`는 해당 가설을 명시적으로 참조하는 점검만 보여줍니다. 가설과 현장 확인 결과를 따로 보존합니다.

모의 센서 신호 7건을 Node-RED에서 재생하고 인수인계 보고서·장비 이력·AAS·ERP·온톨로지를 메모리에서 연결합니다. SHACL 검증 후 조회하며 실제 공장 시스템과 연결하지 않습니다. `--turtle`은 이후 정비까지 포함한 전체 그래프를 내보냅니다. 파일을 저장할 때는 새 파일명을 사용하세요. 내보낸 그래프를 다시 조회할 때는 사업장과 발행 주체가 포함된 전체 이벤트 IRI를 사용합니다.
