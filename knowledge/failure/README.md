# Failure modes · 고장 유형

[한국어](#한국어) · [OWL vocabulary](failure.ttl) · [Equipment types](../equipment/equipment.ttl) · [Mapping code](index.js) · [Tests](../../test/failure.test.js)

The local catalog maps findings from `node-red-contrib-vibration` 0.4.0 to inspection candidates. A mode describes a kind of problem. It does not assert an occurrence, cause or confirmed repair.

| Finding code | English | 한국어 | Target / 대상 |
| --- | --- | --- | --- |
| `outer-race` | Outer race fault | 외륜 결함 | Bearing / 베어링 |
| `inner-race` | Inner race fault | 내륜 결함 | Bearing / 베어링 |
| `ball` | Rolling element fault | 전동체 결함 | Bearing / 베어링 |
| `cage` | Cage fault | 케이지 결함 | Bearing / 베어링 |
| `unbalance` | Rotor unbalance | 회전체 불평형 | Pump or motor / 펌프 또는 모터 |
| `misalignment` | Shaft misalignment | 축 정렬 불량 | Pump or motor / 펌프 또는 모터 |

## Reading a report

`failureModes` preserves the zero-based order of `findings`. Original confidence and evidence stay in the source finding. A known code and eligible target yield `candidate`. A baseline without findings returns an empty list. No output here certifies equipment health.

| Status | Meaning | Result |
| --- | --- | --- |
| `candidate` | Code and target class match | The target is the scoped part or asset IRI |
| `unknown-code` | No catalog entry | Retain the original code without a target |
| `unresolved-target` | Missing or conflicting equipment record | Verify the installation and AAS |
| `not-applicable` | Known class outside the allowed scope | Review the classification |

Only candidates enter `impact.evidence.failureModes`. Unresolved mappings add a reason to `impact.unknowns` and leave their target null. The original vibration finding still triggers a production review. An asset-level finding does not identify a particular rotor or coupling.

## Extending the catalog

The Turtle file imports the equipment ontology by IRI. The builder loads the two local files with N3. `appliesTo` is an annotation whose class IRIs the application checks explicitly. General OWL inference is outside this example.

Add a named mode in one supported group, a unique analyzer code, English and Korean labels and one or more applicable direct subclasses of the corresponding equipment class. Add positive and negative cases. Regenerate the embedded flow and reload it in Node-RED after running the tests.

~~~sh
node blueprints/pump-handover/sync-flow.js
npm test
npm run failure:lookup -- ball
~~~

## 한국어

위 표는 분석기 코드와 장비 온톨로지의 적용 대상을 연결합니다. `ball`은 전동체 소견이며 `cage`는 케이지 소견입니다. 불평형과 축 정렬 불량은 설비 수준에서 검토합니다. 특정 회전자나 커플링이 원인이라고 단정하지 않습니다.

`failureModes`에서 `findingIndex`는 0부터 시작하는 원본 소견 번호입니다. 원본 `findings`에서 신뢰도와 근거를 확인하세요. 코드와 대상이 맞으면 `candidate`로 표시합니다. 미등록 코드는 `unknown-code`, 장착 이력 누락이나 충돌은 `unresolved-target`, 적용 클래스 불일치는 `not-applicable`입니다. 이 세 경우에는 대상을 비우고 `impact.unknowns`에 이유를 남깁니다. 소견이 없는 경우 빈 목록을 반환합니다.

실습에서는 외륜 충격을 모의 파형으로 검증합니다. 나머지 유형은 모의 분석 지표로 매핑을 시험합니다. 실제 점검 결과는 별도 근거가 필요합니다.

새 유형을 기여할 때는 [정의 파일](failure.ttl)에 고유 코드, 한영 이름, 적용 클래스를 추가하세요. 정상 연결과 잘못된 연결을 각각 시험하고 위 명령으로 플로우를 갱신한 뒤 Node-RED에 다시 불러오세요.
