# Diagnostic analyzer v1.0 · 진단 분석기 공통 입출력

[한국어](#한국어) · [Input](input.schema.json) · [Output](output.schema.json) · [Runner](index.js) · [Vibration adapter](vibration.js) · [RMS example](demo.js) · [5-NN comparison](../../blueprints/pump-handover/anomaly/README.md) · [Tests](../../test/analyzer.test.js)

From the repository root run `npm ci` and `npm run analyzer:demo -- --details`. The demo runs the vibration rules and an RMS calculator on the same two synthetic frames.

| Field / 항목 | Contract / 규칙 |
| --- | --- |
| `schemaVersion` | `1.0` on input and output |
| `event`, `point` | Copy site-scoped references from the input unchanged |
| `capturedAt`, `simulated` | UTC timestamp with milliseconds and a boolean source flag |
| `signal` | One uniformly sampled channel with `quantity`, `unit`, `sampleRateHz` and finite `values` |
| `context` | Object with optional `rpm`, `bpfoOrder` and `specificationId` |
| `analyzer` | ID and version. The vibration example uses the configured package version |
| `metrics` | Named numeric values with explicit units. Use `1` for dimensionless ratios |
| `findings` | Ordered records with `fault`, `confidence` (low, medium or high) and nonempty `evidence` |
| `warnings` | List of messages, required even when empty |

## Write an adapter

Pass a synchronous or asynchronous function to `runAnalyzer(input, adapter)`. The runner validates the input, gives the adapter a copy and checks the output, including identity and known vibration units. Try this example in Node.js from the project root.

```js
const { runAnalyzer } = require('./contracts/analyzer');
const { exampleInput } = require('./contracts/analyzer/demo');

function peak({ schemaVersion, event, point, signal }) {
    const value = signal.values.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
    return {
        schemaVersion, event, point,
        analyzer: { id: 'sample-peak', version: '1.0' },
        status: 'ok',
        metrics: { peak: { value, unit: signal.unit } },
        findings: [],
        warnings: ['Peak magnitude only']
    };
}

exampleInput('impacts').then(input => runAnalyzer(input, peak)).then(console.log);
```

Use `ok` for a completed analysis. Empty findings mean no finding was reported. Use `unavailable` with empty metrics, empty findings and at least one warning when a known limitation prevents analysis. Validation errors and unexpected exceptions propagate to the caller.

The pump profile requires one second of acceleration in `g`, a sampling rate above 8,000 and up to 65,536 Hz, shaft rpm and an AAS bearing specification with BPFO order. `BPFO.freq` is in Hz, `BPFO.amp` in g and `shaft.x1` in mm/s. Document the units for new metrics and include adapter tests.

## Node-RED

`Prepare analyzer input` normalizes the signal before `Check bearing` reads `payload.signal.values`. `Normalize analyzer output` converts the native result. `Build handover` validates it before retry tracking and storage. The flow embeds standalone validators. After contract changes run `node blueprints/pump-handover/sync-flow.js` and `npm test`. Existing `bpfoHz`, `bpfoRatio` and `findings` remain available. The report stores the result without raw samples.

For another adapter replace the analysis and normalization nodes together. Return the common result in `msg.payload` and preserve the rest of the message. New methods need their own evidence mapping before producing ontology hypotheses.

## 한국어

루트에서 `npm ci` 후 `npm run analyzer:demo -- --details`를 실행합니다. 진동 진단기와 RMS 계산기가 같은 기준·충격 신호를 각각 분석합니다. RMS는 신호 크기만 계산합니다.

1. 입력에는 사업장 범위의 이벤트·측정 위치 식별자, 측정 시각, 모의 여부, 등간격 단일 채널 신호와 분석 조건을 담습니다. 펌프 예제는 가속도 `g` 단위의 1초 파형, 8,000 Hz 초과 65,536 Hz 이하의 표본 주파수, 회전수, 베어링 사양과 외륜 주파수 차수를 사용합니다.
2. 위 `peak` 예제처럼 동기 또는 비동기 함수를 작성해 `runAnalyzer`에 전달합니다. 실행기는 입력 사본을 넘기고 반환된 이벤트·위치, 결과 형식과 알려진 진동 지표 단위를 검사합니다. 새 지표는 단위와 검증 사례를 함께 추가하세요.
3. `ok`와 빈 소견 목록은 분석이 끝났고 보고한 소견이 없음을 뜻합니다. 분석이 불가능하면 `unavailable`, 빈 지표 객체, 빈 소견 목록, 사유를 담은 경고를 반환합니다. 잘못된 입력이나 예기치 않은 예외는 호출자에게 전달합니다.
4. 인수인계 보고서의 `analyzerResult`에서 분석기 ID·버전과 지표·소견·경고를 확인합니다. 원시 파형은 포함하지 않습니다. 기존 보고서의 `findings`는 분석 불가일 때 `null`이며 생산 영향은 미확인으로 남습니다.

Node-RED에서 분석기를 교체하려면 `Check bearing`과 `Normalize analyzer output`을 함께 교체하고 다른 메시지 필드는 유지한 채 `msg.payload`로 공통 결과를 반환하세요. 현재 진단 온톨로지의 규칙은 기존 진동 분석기에만 연결됩니다. 다른 분석법을 연결하려면 별도 근거 매핑을 추가하세요. 규격 변경 후 `node blueprints/pump-handover/sync-flow.js`로 흐름을 갱신하고 `npm test`로 확인합니다.
