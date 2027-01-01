# Diagnosis ontology · 진단 온톨로지

[한국어](#한국어) · [Turtle](diagnosis.ttl) · [Compiler and report logic](index.js) · [Failure modes](../failure/README.md)

Run `npm run diagnosis:demo` from the project root after `npm ci`. The offline Node-RED example prints two `diagnosis` objects from simulated pump measurements. The baseline produces no findings. The impact event suggests an outer race fault on BR-001 at factory-01.

| Method / 분석법 | Indicator / 지표 | Finding / 소견 | Target / 대상 |
| --- | --- | --- | --- |
| Envelope harmonics / 포락선 고조파 | BPFO | outer-race / 외륜 | Bearing / 베어링 |
| Envelope harmonics | BPFI | inner-race / 내륜 | Bearing |
| Envelope harmonics | BSF | ball / 전동체 | Bearing |
| Envelope harmonics | FTF | cage / 유지기 | Bearing |
| Shaft harmonics / 회전축 고조파 | 1X | unbalance / 불평형 | Asset / 설비 |
| Shaft harmonics | 2X | misalignment / 정렬 불량 | Asset |

Follow `hypotheses[].supportedBy` to `evidence[].id`. Each evidence record links to the analysis via `generatedBy` and the Turtle rule via `appliesRule`. `analysis.analyzes` identifies the site-scoped event. `findingIndex` indexes the original `findings` array from zero. The flow copies analyzer output, including bearing frequency in Hz, shaft levels in mm/s RMS and dimensionless ratios. `configuredVersion` comes from package.json.

A hypothesis stays `suspected` at any confidence. `unresolved` lists skipped findings and reasons. `partial` means some findings produced hypotheses. `unavailable` means the findings array was absent. An empty array yields `no-finding`. Neither state certifies equipment health.

## 한국어

저장소 루트에서 `npm ci` 후 `npm run diagnosis:demo`를 실행합니다. 외부 서버 없이 모의 펌프의 기준 신호와 충격 신호를 비교합니다. 충격 예제에서는 factory-01의 BR-001 베어링에 외륜 이상이 의심됩니다.

1. `hypotheses[].supportedBy`와 같은 `id`를 가진 근거를 `evidence`에서 찾습니다.
2. `findingIndex`로 원본 `findings` 배열의 소견을 확인합니다. 번호는 0부터 시작합니다. `metrics`에는 분석기가 출력한 주파수(Hz), 회전축 속도(mm/s RMS) 또는 무차원 비율 등이 담깁니다.
3. `appliesRule`로 위 표에 해당하는 규칙을 찾고 `generatedBy`와 `analysis.analyzes`를 따라 측정 이벤트와 위치를 확인합니다. `configuredVersion`은 프로젝트에 지정한 분석기 버전입니다.

근거나 대상이 불충분하면 `unresolved`에 보류 사유를 남깁니다. 일부만 가설로 연결되면 `partial`입니다. 소견 목록이 없으면 `unavailable`, 빈 목록이면 `no-finding`입니다. 두 상태 모두 정상 판정을 보장하지 않습니다. 신뢰도가 높아도 가설은 `suspected`로 유지됩니다.

## Adding a rule · 규칙 추가

Update the [failure catalog](../failure/failure.ttl), the analyzer mapping in [index.js](index.js) and [diagnosis.ttl](diagnosis.ttl) together. Run `node blueprints/pump-handover/sync-flow.js` and `npm test`. The compiler checks one rule per mode and verifies each method and indicator before embedding the rules in the flow.

규칙 변경 후 위 명령으로 흐름을 다시 생성하고 테스트합니다. 분석 지표와 고장 유형의 대응이 잘못되거나 규칙이 누락되면 생성이 중단됩니다.
