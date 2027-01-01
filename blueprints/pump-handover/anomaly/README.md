# Pump novelty detection · 펌프 이상 탐지 비교

[한국어](#한국어) · [Signals](signals.js) · [5-NN](model.js) · [Comparison](index.js) · [Analyzer v1.0](../../../contracts/analyzer/README.md) · [Tests](../../../test/anomaly.test.js)

Run `npm ci` at the repository root. The experiment uses synthetic pump-01 data and runs offline. It does not modify Node-RED, the graph or stored reports.

```sh
npm run anomaly:compare
npm run anomaly:compare -- --include-load
npm run anomaly:compare -- --details
npm run --silent anomaly:compare -- --json
npm run anomaly:compare -- --html comparison.html
```

The default table counts alerts by scenario. `--details` lists disagreements and unavailable results. `--json` includes the event, reference label, rule evidence, features and distance per frame. `--html` creates a new Korean report with both profiles and refuses to overwrite an existing file.

## Experiment

Each one-second frame contains 16,384 acceleration samples in g at 1,500 rpm. The generator fixes the repetitive impact frequency at 90 Hz independently of the bearing specification. Labels come from the injected waveform. Neither adapter receives the label or scenario. Load changes are normal by design. An isolated shock is an anomaly with no assigned fault type.

1. Train on seeds 15000–15039. Center each waveform. Extract RMS, crest factor, kurtosis and RMS of successive differences. Standardize each feature with the training mean and population standard deviation. Store the 40 vectors.
2. Score seeds 15040–15059 by Euclidean distance to the fifth nearest training vector. Set the threshold to the 19th smallest calibration distance (nearest-rank 95th percentile). Flag strictly larger distances. This score is not a probability. `signal-anomaly` uses the low confidence category for review and carries no bearing fault diagnosis.
3. Pass seeds 15060–15099 to both adapters. Any nonempty finding list counts as an alert. Unknown results are counted separately and excluded from rate denominators. The ML adapter rejects changed operating profiles and flat waveforms as unavailable. It never sees real sensor data in this demo.

| Scenario / 신호 | Label / 분류 | Rules / 규칙 | 5-NN baseline / 기준 학습 | 5-NN mixed / 혼합 학습 |
| --- | --- | ---: | ---: | ---: |
| Baseline / 기준 | Normal | 0/8 | 2/8 | 3/8 |
| Load change / 정상 부하 변화 | Normal | 0/8 | 8/8 | 4/8 |
| Weak periodic impacts / 약한 반복 충격 | Anomaly | 8/8 | 8/8 | 8/8 |
| Periodic impacts / 반복 충격 | Anomaly | 8/8 | 8/8 | 8/8 |
| Single shock / 단발 충격 | Anomaly | 0/8 | 8/8 | 8/8 |

Precision = TP / (TP + FP). Recall = TP / (TP + FN). False positive rate = FP / (FP + TN). A zero denominator yields `null`. The rule analyzer looks for specific faults, so its silence on isolated shocks is expected. These counts compare alerts against the synthetic signal labels only.

`--include-load` replaces half the normal training and calibration frames with higher rotational amplitudes. This follow-up was chosen after inspecting the baseline results and reuses the same 40 evaluation frames. It demonstrates sensitivity to operating conditions. Independent field data would be needed to estimate deployment performance.

## 한국어

루트에서 `npm ci` 후 위 명령을 실행합니다. `--details`는 판단이 다르거나 분석할 수 없었던 건을, `--json`은 모든 평가 이벤트의 근거와 지표를 출력합니다. `--html`은 두 학습 조건을 전환할 수 있는 보고서를 새 파일로 저장합니다.

- **학습**에 정상 신호 40건을 사용합니다. 평균을 뺀 파형에서 RMS, 파고율, 첨도, 연속 표본 차이의 RMS를 구하고 학습 자료의 평균과 표준편차로 표준화합니다.
- **임계값**은 별도 정상 신호 20건으로 정합니다. 각 신호에서 다섯 번째로 가까운 학습 표본까지의 거리를 계산해 20개 중 19번째로 작은 값을 임계값으로 사용합니다. 거리가 이를 초과하면 일반 이상 소견을 냅니다. 거리와 낮은 신뢰도 표시는 고장 확률을 뜻하지 않습니다.
- **평가**는 별도 신호 40건을 두 분석기에 동일하게 입력합니다. 소견이 하나 이상이면 경보로 집계합니다. 분석 불가는 따로 세고 비율 계산에서 제외합니다. 표의 숫자는 각 신호 8건 중 경보 건수입니다.
- **해석**은 합성 신호의 변화 감지에 한정합니다. 단발 충격은 이상으로 표시했지만 베어링 고장으로 확정하지 않습니다. 특정 고장 패턴을 찾는 진동 규칙은 단발 충격에 경보를 내지 않았습니다.
- **혼합 학습**은 첫 결과를 본 뒤 학습·임계값 설정 자료의 절반을 정상 부하 변화로 바꾼 추가 실험입니다. 평가 자료는 그대로입니다. 부하 변화 오탐은 8건에서 4건으로 감소했고 기준 신호 오탐은 2건에서 3건으로 증가했습니다. 실제 현장 성능은 독립적인 자료로 검증해야 합니다.

기존 펌프 인수인계 흐름은 진동 규칙을 유지합니다. 이 비교 실험은 그래프나 저장된 보고서를 변경하지 않습니다.
