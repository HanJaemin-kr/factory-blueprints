# Shift handover evaluation · 인수인계 평가

[한국어](#한국어) · [Model setup](README.md) · [Cases](../../knowledge/questions/cases.json) · [Tests](../../test/handover-evaluation.test.js)

Run at the repository root after `npm ci`. The first command needs no model. For the other commands, follow the local model setup above.

```sh
npm run handover:evaluate
npm run handover:evaluate -- --model agents/handover/qwen2.5-0.5b-instruct-q4_k_m.gguf --lang en
node agents/handover/evaluate.js --model agents/handover/qwen2.5-0.5b-instruct-q4_k_m.gguf --json
npm run handover:review -- --model agents/handover/qwen2.5-0.5b-instruct-q4_k_m.gguf --event demo-pump-01-0730 --review-as-of 2026-05-13T09:00:00Z --lang en --out review-01.json
```

The evaluator groups the 20 synthetic case checks by event and inspection cutoff, giving 10 distinct inputs. Each pair shares one MCP response. The baseline is the fixed selection rule in the step 18 template. Both versions use the same step 17 statements and renderer. The model selects highlights and a review question. Without `--model` only the template runs.

- `sourceErrors` counts disagreements between raw MCP evidence and expected fields in the case file. `errors` counts failed checks including changed statements, wrong IDs and mismatched times. Selected part, lot, stock, diagnosis and inspection values are also checked against raw records.
- `missing` counts omitted facts, citations, source links and unresolved flags. A single edit can fail multiple checks. These counts are not percentages or a general measure of factual accuracy.
- `comparison` records matching highlight sequences, matching review questions and the number of distinct model questions. Review the questions for relevance even if every automated check passes.
- `generationMs` measures composition including local model loading, excluding shared evidence retrieval. Totals sum all scenarios. `reviewMs` remains null in automated runs. Exit codes 0, 1 and 2 indicate passing checks, detected differences and execution failure respectively.

In a terminal, the review command generates both versions before timing, hides mode labels and randomizes the order. Press Enter when ready for each draft. Verify part identity, inspection timing, lot, available quantity, uncertainty and citations. Submit 1 for acceptable or 2 for revision. Use q at the verdict prompt to abort. The timer includes display and decision entry. The optional new JSON file records order, verdicts and elapsed milliseconds. Negative `llmMinusTemplateMs` means the LLM version took less time in that pair. Familiarity can affect the second reading. Compare multiple reviewers and cases before drawing conclusions. No decisions are sent to plant systems.

## 한국어

저장소 루트에서 `npm ci` 후 위 명령을 실행하세요. 첫 명령은 규칙 기반 서식만 검사합니다. 두 방식을 비교하려면 [모델 준비](README.md#한국어) 후 `--model`을 지정하세요. 한국어는 `--lang en`을 생략합니다.

모의 현장 사례와 반례 20건을 측정 이벤트와 점검 기준 시각별로 묶어 10개 조건으로 평가합니다. 각 조건에서 MCP 근거를 한 번 조회합니다. 비교 기준은 18단계 서식의 고정된 문장 선택 규칙입니다. 두 방식 모두 17단계 문장과 같은 출력 형식을 사용하며 LLM은 요약 문장과 검토 질문을 고릅니다.

| 항목 | 해석 |
| --- | --- |
| `sourceErrors` | 사례별 기대값과 MCP 원본 필드의 불일치 |
| `errors` | 문장 변조, 출처 오류, 시각 불일치 등 검사 실패. 부품·LOT·재고·진단·점검의 주요 값은 원본과도 대조 |
| `missing` | 문장, 출처, 원본 연결, 미확정 표시 누락 |
| `comparison` | 핵심 문장 순서와 질문이 일치한 건수, 모델이 선택한 질문의 종류 수 |
| `generationMs` | 공통 조회 이후 초안 구성 시간. 모델 로딩 포함. 합계는 전 조건의 누적값 |
| `reviewMs` | 실제 검토 시간. 자동 평가에서는 미측정으로 유지 |

한 오류가 여러 검사에 걸릴 수 있습니다. 검사 통과만으로 현장 정확도나 요약의 유용성을 보장할 수 없습니다. 종료 코드 0은 통과, 1은 차이 발견, 2는 실행 실패입니다.

검토 명령은 두 초안을 미리 생성하고 방식 이름을 가린 뒤 무작위 순서로 보여줍니다. 각 초안마다 준비되면 Enter를 누르세요. 부품·점검 시각·LOT·가용 수량·미확정 표시와 각주를 확인하고 적합하면 1, 수정이 필요하면 2를 입력합니다. 판정 단계에서 q를 입력하면 저장 없이 중단합니다. 표시 시작부터 판정 입력까지 측정합니다. `--out`에는 새 파일명을 지정하세요. 결과에는 순서와 판정, 소요 시간이 기록됩니다. `llmMinusTemplateMs`가 음수면 해당 비교에서 LLM 초안 검토가 더 빨랐다는 뜻입니다. 두 번째 읽을 때 생기는 학습 효과를 고려해 여러 담당자와 사례로 반복하세요. 검토 결과는 설비나 업무 시스템에 전송되지 않습니다.
