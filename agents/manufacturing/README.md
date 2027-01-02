# Manufacturing agent · 제조 AI 에이전트

[한국어](#한국어) · [CLI](index.js) · [Examples](intents.json) · [Tests](../../test/agent.test.js) · [MCP](../../mcp/evidence/README.md)

Use Node.js 24+ and run `npm ci` once at the repository root. The agent starts the local MCP server over stdio. The default dataset contains seven simulated measurements.

```sh
npm run agent:demo
npm run agent:ask -- "Which production lot and spare parts were available?" --event demo-pump-01-0730
npm run agent:ask -- "Was the bearing confirmed?" --event demo-pump-01-0730 --review-as-of 2026-05-13T09:00:00Z
node agents/manufacturing "Which lot?" --event overlap --json
```

The local classifier compares text spans with labeled phrases using character bigrams and trigrams. A similarity score of 0.72 or higher selects a topic. Scores describe wording similarity only. A question can select several topics. The agent lists observations first, then calls the relevant tools or requests the complete record for all three topics. Templates turn returned records into statements. Step 18 uses these statements for a [cited handover draft](../handover/README.md).

Select a single measurement with `--event`, or narrow the list with `--site factory-01 --asset pump-01 --at 2026-05-12T07:30:00Z`. Put timestamps with explicit offsets in flags. Only linked inspections use `--review-as-of`, which defaults to capture time. Add `--api-port 18082` to query a running local evidence API. With `--json` inspect `matches`, `trace`, `facts[].sources` and `evidence`. Use Node directly for clean JSON output.

Requests to act, such as "order 3 bearings", are refused early by [command.js](command.js). Unrecognized wording can slip past that check, but only read-only tools can be called.

**Known limit.** All 44 [regression phrasings](questions.json) route correctly because the phrases were tuned on them. On 24 questions written afterwards (`unseen`) the score was 9. Do not copy `unseen` wording into `intents.json`. Write new unseen questions when measuring a change.

## 한국어

Node.js 24 이상에서 저장소 루트의 `npm ci`로 의존성을 설치하세요. 기본 모의 측정 7건을 조회할 때 MCP 서버가 자동으로 시작되고 종료됩니다.

```sh
npm run agent:ask -- "펌프 1호 재고는?"
npm run agent:ask -- "진동 이상과 생산 LOT, 재고는?" --event demo-pump-01-0730
npm run agent:ask -- "진동 이상과 생산 LOT, 재고는?" --event demo-pump-01-0730 --review-as-of 2026-05-13T09:00:00Z
node agents/manufacturing "사업장 2 펌프 1호 재고" --json
```

첫 질문은 후보를 보여줍니다. `--event`로 측정을 고르거나 `--site factory-01 --asset pump-01 --at 2026-05-12T07:30:00Z`로 범위를 좁히세요. 날짜와 시각은 시간대가 포함된 옵션으로 지정합니다. `--review-as-of`는 가설에 연결된 점검 결과만 해당 시각까지 조회합니다. 생략하면 측정 시각이 기준입니다. 두 번째와 세 번째 답변에서 LOT-A와 가용 재고 3개는 같고 WO-104 점검 결과만 추가됩니다. 로컬 근거 API가 실행 중이면 `--api-port 18082`로 연결할 수 있습니다.

질문을 두 글자와 세 글자 단위로 나눠 [예문](intents.json)과 비교합니다. 유사도 0.72 이상인 분야를 선택하며 이 수치는 진단의 확률을 뜻하지 않습니다. 측정 한 건을 찾으면 필요한 분야만 조회하고 세 분야 모두 필요하면 전체 근거를 한 번에 받습니다. 답변은 조회 결과를 정해진 문장에 넣어 만듭니다. 18단계에서 이 문장으로 [인수인계 초안](../handover/README.md#한국어)을 만듭니다. `--json`에서 분류 근거 `matches`, 도구 호출 `trace`, 문장별 출처 `facts[].sources`, 원본 조회 결과 `evidence`를 확인하세요.

"베어링 3개 발주해줘" 같은 실행 요청은 [command.js](command.js)에서 먼저 거절합니다. 일부 표현은 이 검사를 통과할 수 있지만 호출 가능한 도구는 모두 읽기 전용입니다.

**알려진 한계** · [회귀 질문](questions.json) 44개는 예문을 맞춰 조정했기 때문에 모두 통과합니다. 이후 새로 쓴 질문 24개(`unseen`)에서는 9개만 맞았습니다. `unseen` 표현을 `intents.json`에 옮기지 말고, 변경 효과를 잴 때는 새 질문을 작성하세요.

| Status | Meaning | 의미 |
| --- | --- | --- |
| answered | Requested records returned | 조회 결과 제공 |
| partial | Unresolved evidence, e.g. overlapping assignments | 생산 배정 중복 등 미확정 근거 포함 |
| needs_selection | Narrow the scope | 사업장·설비·측정 선택 필요 |
| not_found | No matching observation | 해당 측정 없음 |
| invalid_time | Check time flags and cutoff | 시각 옵션 또는 순서 확인 |
| unsupported / read_only | Unknown topic or action request | 지원 범위 밖 질문 또는 실행 요청 |
| unavailable | Tool failure or inconsistent evidence | 조회 실패 또는 근거 불일치 |

Only five read-only tools are eligible. Wording can be misclassified. Verify the sources before acting. Add new terminology to [intents.json](intents.json) and test both a matching question and a counterexample with `node --test test/agent.test.js`.

읽기 전용 도구 5개만 호출합니다. 표현에 따라 분류가 틀릴 수 있으므로 현장 판단 전에 출처를 확인하세요. 현장 용어를 기여할 때는 [예문](intents.json)에 표현을 추가하고 해당 질문과 반례를 [테스트](../../test/agent.test.js)에 넣어 `node --test test/agent.test.js`로 확인하세요.
