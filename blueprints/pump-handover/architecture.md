# Pump handover · 펌프 인수인계 구조도

[Project roadmap](../../docs/ROADMAP.md) · [전체 로드맵](../../docs/ROADMAP.ko.md)

## Running locally · 현재 구현

```mermaid
flowchart LR
    P["pump-01 · 1,500 rpm"] --> R["측정 시점의 베어링 조회"]
    Q["pump-02 · 1,200 rpm"] --> R
    E["motor-01 · DE / NDE"] -->|측정 위치| R
    A["로컬 AAS JSON"] -->|기본| R
    X["Eclipse BaSyx 서버"] -->|BASYX_URL 설정| R
    B["모델별 사양 · BearingA / BearingB"] --> R
    M["MQTT · 로컬 Mosquitto"] --> V["센서 메시지 검증"] --> R
    R -->|MQTT 파형| D
    R -->|모의 입력| S["기준 또는 충격 신호 생성"]
    S --> D["Node-RED 진동 분석"]
    D --> H["설비·측정 위치·측정 시각으로 정비 조회"]
    W["모의 CMMS · 접수, 시작, 완료, 취소 시각"] --> H
    H --> L["진행 작업과 최근 완료 정비 구분"]
    L --> J["측정 당시 생산 작업지시와 LOT 조회"]
    MES["모의 MES · 설비 배정과 생산 구간"] --> J
    J --> K["측정 당시 교체용 베어링 가용 수량"]
    ERP["모의 ERP · 품목, 보유량, 예약량"] --> K
    R -->|베어링 사양 ID| K
    K -->|기본| O["Shift report · Debug"]
    K -->|저장 모드| T["InfluxDB 2.7"] -->|쓰기 성공| O
    T --> G["Grafana · 측정 추세와 정비 근거"]
    T --> Q2["최근 20건 조회"]
```

Each pump references a model through its own installation record. At the example capture time both reference BearingA. The same order gives different frequencies at different speeds. [Run the comparison](../../README.md#run-locally).

측정 시점에 두 펌프는 같은 모델을 사용합니다. 베어링 사양은 공통으로 관리하고 각 펌프의 장착 기간과 정비 기록은 따로 관리합니다. [실행 방법](../../README.ko.md)

## Proposed integrations · 확장 계획

```mermaid
flowchart LR
    S[Sensor] -.-> M[MQTT] --> N[Node-RED]
    A[AAS / BaSyx] -->|Bearing specification| N
    N --> T[InfluxDB] --> G[Grafana]
    T -.-> ML[Anomaly detection]
    A -.-> K[Knowledge graph]
    O[Ontology] -.-> K
    W[Maintenance records] -.-> K
    P["MES · production lots"] -.-> K
    I["ERP · parts availability"] -.-> K
    K -.-> R["Read-only evidence API"]
    R -.-> E[AI agent]
    T -.-> R
    ML -.-> R
    U[Operator question] -.-> E
    E -.-> L[LLM draft] -.-> H[Human review]
    G -.-> H
```

Dashed lines show future integrations. The same rules run with embedded data or read-only BaSyx lookups. The simulator uses the same specification as the analysis, so these checks demonstrate data flow only.

점선은 향후 연동 계획입니다. 현재는 로컬 JSON 또는 BaSyx에서 사양을 읽습니다. MQTT 수신은 모의 파형으로 검증했습니다. 모의 신호 생성과 분석에 같은 사양을 사용하므로 실제 설비의 진단 정확도는 별도로 검증해야 합니다.
