# Contributing to Factory Blueprints

[Roadmap](docs/ROADMAP.md) · [한국어 로드맵](docs/ROADMAP.ko.md) · [Pump example](blueprints/pump-handover/README.md)

Start with a decision someone needs to make. You can [suggest a scenario](.github/ISSUE_TEMPLATE/blueprint.md) in English or Korean without writing code. Include the question, one safe example, the expected answer and a condition that would change it.

## Choose a contribution

| Contribution | Include | How to check it |
| --- | --- | --- |
| Field scenario or diagnostic counterexample | A synthetic observation, assumptions and missing evidence | Explain what can be concluded and what remains unknown |
| Dataset or site mapping | A small permitted sample, units, timestamps and source-to-target fields | Give the expected normalized values and one invalid case |
| Knowledge model | A question, definitions and a relationship or constraint | Supply an example that satisfies it and one that violates it |
| Connector, analyzer or agent tool | Input, output and failure behavior | Add an offline test for a good input and a failure |
| Validation or documentation | Reproduction steps, version and expected result | Report what you tried, including any mismatch |
| Complete blueprint | A folder under `blueprints/` with a README, runnable example and synthetic inputs | Follow the [template](blueprints/TEMPLATE.md) and include an importable flow for Node-RED examples |

For equipment or unit changes, run `npm run shacl:check` after `npm ci`. To validate your own Turtle file, replace the example path in `npm run shacl:check -- --equipment knowledge/equipment/example.ttl`. The [validation guide](knowledge/shacl/README.md) includes a failing fixture and the expected violations.

장비나 단위를 변경했다면 `npm run shacl:check`로 확인하세요. [검증 안내](knowledge/shacl/README.md#한국어)에 기여할 장비 파일 검사 방법과 오류 예시가 있습니다.

Check the [step status](docs/ROADMAP.md) before proposing a dependency on a future service. A standalone fixture or a design note can come first.

## MES and ERP adapters · MES·ERP 어댑터

Use [synthetic HTTP responses](adapters/mes-erp/README.md) and `node --test test/systems.test.js` to verify a mapping. Include an incorrect scope and an incomplete response. Keep credentials, site addresses and real order data private.

[모의 응답](adapters/mes-erp/README.md#한국어)으로 다른 사업장·품목과 불완전한 응답을 거부하는지 확인하세요. 인증 정보, 현장 주소와 실제 생산·주문 내역은 제외하세요.

## Catalog · 목록 등록

Follow the [catalog guide](catalog/README.md#add-an-entry) to add bilingual metadata, rebuild the browser list and test your entry.

[카탈로그 안내](catalog/README.md#한국어)에 따라 한영 설명을 등록하고 브라우저 목록을 갱신한 뒤 검색을 확인하세요.

## Module compatibility · 외부 모듈 호환성

Use the [compatibility guide](modules/README.md) to check a site alias or a trusted analyzer. Attach the `--json` results, a synthetic example and a failure case. Run `npm run test:modules` to exercise both languages.

[검증 안내](modules/README.md#한국어)에 따라 현장 코드나 신뢰하는 분석기를 검사하세요. `--json` 결과와 모의 입력, 실패 사례를 함께 첨부하세요. `npm run test:modules`로 두 언어를 검증합니다.

## Analyzer adapters · 분석기 연결

Start with the [v1.0 contract and RMS example](contracts/analyzer/README.md). Run `npm run analyzer:demo -- --details` and `npm test`. Keep input and output examples synthetic. Include the expected units and a failure case.

[분석기 규격과 RMS 예제](contracts/analyzer/README.md#한국어)를 참고하세요. 가상 입력과 결과, 기대 단위, 분석이 불가능한 경우를 함께 제시하세요.

## Python and JavaScript SDKs · 조회 SDK

Run `npm run test:sdk` with Node.js and Python after changing the [clients](sdk/README.md) or HTTP contract.
Keep the same event identity, inspection cutoff and error codes in both languages.

[SDK](sdk/README.md#한국어)나 HTTP 규격을 변경하면 `npm run test:sdk`로 두 언어의 측정 식별자, 점검 기준 시각과 오류 코드를 비교하세요.

## Read-only MCP tools · MCP 조회 도구

Run `npm run mcp:demo` and `node --test test/mcp.test.js` after changing the [tool contracts](mcp/evidence/README.md). Check that responses keep event identity, capture time and review cutoff distinct in both modes.

[MCP 도구](mcp/evidence/README.md#한국어)를 변경할 때는 기본 모드와 HTTP 모드 모두에서 이벤트 식별자와 측정·점검 시각을 확인하세요.

## Field questions · 현장 질문

[Share a question and counterexample](.github/ISSUE_TEMPLATE/field-question.md) in Korean or English. For existing events, contributors can add a pair to [cases.json](knowledge/questions/cases.json) and run `npm run graph:check`. Use independent evidence to set expectations. Review mismatches before changing an expected answer.

[질문 양식](.github/ISSUE_TEMPLATE/field-question.md)에 판단이 필요한 상황과 답이 달라지는 조건을 적어주세요. 기존 이벤트라면 [작성 안내](knowledge/questions/README.md#한국어)를 따라 사례를 추가할 수 있습니다. 기대값은 원본 기록으로 정하고 불일치 원인을 먼저 확인하세요.

## Before sharing

- Use synthetic or licensed inputs. Remove credentials, internal addresses, site identifiers and personal information. Obtain permission before sharing field feedback.
- For code changes run `npm ci --ignore-scripts` on Node.js 24 and then `npm test`. If the pump model, resolver or decoder changed, run `node blueprints/pump-handover/sync-flow.js` before testing and include the updated flow.
- For scenarios and docs, describe a manual check or provide an expected result. The maintainer can help turn a counterexample into a regression test.
- Include the roadmap step, if applicable, and what you checked in the pull request.

## First contributions

For a new example, copy the [blueprint template](blueprints/TEMPLATE.md) into your folder as `README.md`. For a change to the existing pump example, see the [design notes](blueprints/pump-handover/README.md).

- Add a test for a pump with no matching work order.
- Add an example that splits a longer MQTT recording into one-second frames with distinct capture times.
- Extend the local AAS example with a second bearing position and a test for selecting the correct position.

For a larger change, open an issue with the use case and a sample result so we can agree on the scope.
