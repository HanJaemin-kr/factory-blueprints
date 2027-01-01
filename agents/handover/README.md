# Cited shift handover · 출처가 있는 교대 인수인계

[한국어](#한국어) · [Agent](../manufacturing/README.md) · [Evaluation / 평가](EVALUATION.md) · [Generation](model.js) · [Validation](draft.js) · [Tests](../../test/handover-draft.test.js)

Run `npm ci` at the repository root with Node.js 24+. `npm run handover:demo` previews a labeled template without inference. For local CPU inference, install the optional runtime in its own folder and supply a trusted instruction-tuned GGUF file. The example uses [Qwen2.5-0.5B-Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/blob/main/qwen2.5-0.5b-instruct-q4_k_m.gguf). Model weights and runtime are excluded from Git.

```sh
npm install --prefix agents/handover --no-save --package-lock=false node-llama-cpp@3.22.5
npm run handover:draft -- --model agents/handover/qwen2.5-0.5b-instruct-q4_k_m.gguf --event demo-pump-01-0730 --lang en --review-as-of 2026-05-13T09:00:00Z
```

The agent retrieves all three domains via read-only MCP. The model selects a lead finding, a distinct supporting record and a review question using a constrained JSON grammar. The renderer copies all statements and their source IDs from the agent and lists unresolved items explicitly. This is extractive summarization. Selection can be imperfect. Check the full record before approving. No operational actions or publishing are available.

Omit `--review-as-of` to exclude later inspections. `--site` narrows event selection. `--api-port` uses a running local evidence API. For structured data use `node agents/handover --demo --event overlap --lang en --json`. Inspect `highlights`, `open`, `facts[].sources` and `trace`. A lookup failure, missing model, invalid reference or generation failure stops the draft. Tests use injected model outputs so CI needs no weights.

## 한국어

저장소 루트에서 Node.js 24 이상으로 `npm ci`를 실행하세요. `npm run handover:demo`는 모델 없이 서식만 확인합니다. 실제 생성은 위 설치 명령으로 선택 패키지를 설치한 뒤 신뢰하는 GGUF 모델 파일을 준비하세요. 예시 모델은 위 링크에서 받아 `agents/handover/`에 둡니다. 모델 파일과 실행 패키지는 Git에서 제외됩니다.

```sh
npm run handover:draft -- --model agents/handover/qwen2.5-0.5b-instruct-q4_k_m.gguf --event demo-pump-01-0730 --review-as-of 2026-05-13T09:00:00Z
node agents/handover --demo --event overlap --json
```

로컬 CPU에서 LLM이 핵심 소견과 관련 기록을 골라 요약하고 검토 질문을 선택합니다. 문장과 각주 ID는 제조 에이전트가 반환한 값으로 고정합니다. 선택되지 않은 근거도 본문에 남기며 미확정 항목은 검토란에 다시 표시합니다. 모델의 중요도 판단은 틀릴 수 있으므로 담당자가 원본을 확인하세요. 작업지시 생성, 발주, 게시 기능은 없습니다.

`--review-as-of`를 빼면 측정 이후 점검은 제외됩니다. `--site`로 사업장을 지정하고 `--api-port`로 실행 중인 로컬 근거 API를 연결할 수 있습니다. `--json`에서 요약 ID `highlights`, 미확정 ID `open`, 출처 `facts[].sources`와 도구 호출 `trace`를 확인하세요. 조회 실패, 모델 누락, 잘못된 참조 또는 생성 실패 시 초안을 만들지 않습니다. 자동 테스트에서는 모델 응답을 주입해 별도 모델 파일 없이 검증합니다.
