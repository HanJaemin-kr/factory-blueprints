# Field questions and counterexamples · 현장 질문과 반례

[한국어](#한국어) · [Cases](cases.json) · [JSON Schema](cases.schema.json) · [Runner](index.js) · [Graph](../graph/README.md) · [Suggest a question](../../.github/ISSUE_TEMPLATE/field-question.md)

After `npm ci`, run from the project root.

```sh
npm run graph:check
npm run graph:check -- --list
npm run --silent graph:check -- review-boundary --json
npm run graph:check -- --file knowledge/questions/cases.json
```

The runner rebuilds the offline graph once, including SHACL checks. It queries both inputs of each pair and compares the requested fields. Question text is a human-readable label. No LLM or natural-language parser is used. `npm test` runs these cases in the existing test workflow.

| ID | Evidence to check / 확인 근거 |
| --- | --- |
| installed-part | [Equipment intervals](../equipment/example.ttl) · 장착 기간과 교체 부품 |
| lot-boundary | [MES](../../blueprints/pump-handover/mes.json) · PO-501의 LOT 전환 |
| lot-overlap | MES · 배정 공백과 중복 후보 |
| mes-coverage | MES · 조회 범위 안과 밖 |
| same-spec | Equipment intervals · 동일 사양을 쓰는 다른 설비와 장착 위치 |
| site-scope | [Second site](../../blueprints/pump-handover/factory-02.json) · 사업장별 창고와 품목 |
| reserved-stock | [ERP](../../blueprints/pump-handover/erp.json) · 전량 예약 시 가용 재고 |
| diagnostic-evidence | [Diagnostic rules](../diagnosis/diagnosis.ttl) · 충격 신호와 기준 신호의 차이 |
| review-boundary | [CMMS](../../blueprints/pump-handover/cmms.json) · WO-104 완료 1밀리초 전과 완료 시각 |
| review-identity | CMMS · 같은 부품의 서로 다른 가설 |

## Add a pair

Copy a case in `cases.json`. Give it a unique ID and a question in both languages. Choose existing events with `npm run graph:query -- --list`. Select expected fields from the schema and verify them against source records. The two sides must have different inputs and at least one shared expectation with different answers. A counterexample is a valid query where a tempting assumption fails. Both sides must pass.

```json
[
  {
    "id": "spare-count",
    "question": {
      "ko": "예약을 제외한 가용 수량은 몇 개인가요?",
      "en": "How many pieces remain after reservations?"
    },
    "example": { "event": "demo-pump-01-0730", "expect": { "available": 3, "unit": "EA" } },
    "counterexample": { "event": "motor-nde", "expect": { "available": 0, "unit": "EA" } }
  }
]
```

`reviewAsOf` is optional and defaults to capture time. Only inspection visibility changes. IDs retain the site and any line or publisher scope. `targets` also retains the resource type. Lists ignore order and preserve duplicates. `0`, `null` and `[]` are different. The JSON result includes the expected answer, observed answer and differing fields. Exit status is 0 for a match, 1 for a mismatch and 2 for invalid input or execution errors.

## 한국어

저장소 루트에서 `npm ci` 후 위 명령을 실행합니다. 모의 이벤트로 그래프를 만들고 SHACL 검증을 거친 뒤 기본 사례와 반례를 각각 조회합니다. 질문 문장은 사람이 읽는 설명입니다. 조회 조건은 `event`와 선택 항목 `reviewAsOf`로 지정합니다.

1. 코드를 작성하지 않고 제안하려면 [현장 질문 양식](../../.github/ISSUE_TEMPLATE/field-question.md)에 질문, 기대 답변, 답이 달라지는 조건, 확인할 기록을 적습니다. 한국어나 영어 한 언어만으로도 제안할 수 있습니다.
2. 기존 이벤트로 재현할 수 있다면 위 JSON처럼 고유 ID와 한영 질문을 작성합니다. `npm run graph:query -- --list`에서 이벤트를 고릅니다. 새 신호나 설비는 먼저 예제 데이터에 추가해야 합니다.
3. `expect`에는 [스키마](cases.schema.json)에 있는 항목 중 확인할 값만 넣습니다. 두 입력은 달라야 하며 공통 항목 중 한 가지 이상은 기대값이 달라야 합니다. 반례도 기대한 대로 조회되면 통과합니다.
4. 별도 파일은 `npm run graph:check -- --file my-cases.json`으로 검사합니다. 기본 회귀 테스트에 포함하려면 검토한 사례를 `cases.json` 배열에 추가하고 `npm test`를 실행합니다.

조회 시각을 생략하면 측정 당시까지의 점검 결과를 보여줍니다. 조회 시각을 바꿔도 생산 LOT와 재고는 측정 당시 기준입니다. 식별자에는 사업장과 필요한 경우 라인·발행 주체를 남깁니다. 목록은 순서만 무시하며 중복 수량은 구분합니다. 0개, 미확인(`null`), 빈 목록(`[]`)을 구분합니다. 종료 코드는 일치 `0`, 답변 불일치 `1`, 입력·실행 오류 `2`입니다.
