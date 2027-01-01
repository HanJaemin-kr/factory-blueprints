# Pump handover · 펌프 인수인계 구조도

[Project roadmap](../../docs/ROADMAP.md) · [전체 로드맵](../../docs/ROADMAP.ko.md)

## Running locally · 현재 구현

```mermaid
flowchart LR
    S1["factory-01 · P-101 · UTC+09"] --> MAP["사업장과 설비 코드 매핑 · UTC 변환"]
    S2["factory-02 · B-P07 · UTC−05"] --> MAP
    MAP -->|사업장별 AAS ID| R
    P["pump-01 · 1,500 rpm"] --> R["측정 시점의 베어링 조회"]
    Q["pump-02 · 1,200 rpm"] --> R
    E["motor-01 · DE / NDE"] -->|측정 위치| R
    A["로컬 AAS JSON"] -->|기본| SEM["semanticId로 장비 온톨로지 용어 확인"]
    SEM -->|장착 시각·위치·사양·차수| R
    X["Eclipse BaSyx 서버"] -->|BASYX_URL 설정| SEM
    B["모델별 사양 · BearingA / BearingB"] --> R
    M["MQTT · 로컬 Mosquitto"] --> V["센서 메시지 검증"] --> R
    R -->|MQTT 파형| INP["분석기 입력 검증"]
    R -->|모의 입력| S["기준 또는 충격 신호 생성"]
    S --> INP --> D["Node-RED 진동 분석"]
    D --> OUT["분석 결과 표준화"] --> H["설비·측정 위치·측정 시각으로 정비 조회"]
    W["모의 CMMS · 접수, 시작, 완료, 취소 시각"] --> H
    H --> L["진행 작업과 최근 완료 정비 구분"]
    L --> J["측정 당시 생산 작업지시와 LOT 조회"]
    MES["모의 MES · 설비 배정과 생산 구간"] --> J
    J --> K["측정 당시 교체용 베어링 가용 수량"]
    ERP["모의 ERP · 품목, 보유량, 예약량"] --> K
    R -->|베어링 사양 ID| K
    K --> REV["진동 소견과 생산 구간 대조 · 후보와 미확인 항목"]
    EQ["장비 온톨로지 · 장착 기간과 부품"] -->|AAS 대조| REV
    D -->|소견 코드| FM["고장 온톨로지 · 부품 및 설비 적용 범위"]
    EQ --> FM -->|점검 후보| REV
    D -->|분석 지표와 원본 소견| DX["진단 온톨로지 · 관측과 분석 근거"]
    FM -->|적용 대상| DX
    DX -->|가설과 보류 사유| REV
    L --> MT["정비 온톨로지 · 작업지시와 완료 조치"]
    EQ -->|교체 전후 장착 이력| MT
    MT -->|과거 가설을 참조하는 점검 기록| REV
    J -->|생산 구간과 LOT 후보| PM["생산·자재 온톨로지"]
    K -->|품목·창고·재고 예약| PM
    EQ -->|장착 부품과 사양| PM
    MT -->|장착 부품과 완료 시각 대조| PM
    PM -->|측정 시점의 생산·자재 정보| REV
    TERMS["공통 용어 · 식별자, 시각, 단위"] --> REV
    REV -->|기본| O["Shift report · Debug"]
    REV -->|저장 모드| T["InfluxDB 2.7"] -->|쓰기 성공| O
    T --> G["Grafana · 측정 추세와 정비 근거"]
    T --> Q2["최근 20건 조회"]
```

Each pump references a model through its own installation record. At the example capture time both reference BearingA. The same order gives different frequencies at different speeds. [Run the comparison](../../README.md#run-locally).

측정 시점에 두 펌프는 같은 모델을 사용합니다. 베어링 사양은 공통으로 관리하고 각 펌프의 장착 기간과 정비 기록은 따로 관리합니다. [실행 방법](../../README.ko.md)

## Offline checks · 오프라인 검증

`npm run shacl:check` validates the [bundled examples](../../knowledge/shacl/README.md) during development. The live Node-RED flow does not run SHACL on incoming messages.

`npm run shacl:check`는 개발 단계에서 [예제 데이터의 관계와 단위](../../knowledge/shacl/README.md#한국어)를 확인합니다. 실시간 수신 메시지에는 기존 Node-RED 검증을 적용합니다.

## Offline knowledge graph · 오프라인 지식 그래프

```mermaid
flowchart LR
    S["모의 센서 프레임 7건"] --> F["Node-RED · Shift report"]
    F --> K["RDF · 메모리 그래프"]
    A["장비 이력·AAS·ERP·온톨로지"] --> K
    K --> V["SHACL 검증"]
    V --> Q["측정 시점과 점검 조회 시각으로 조회"]
    V --> T["Turtle 내보내기"]
    V --> API["로컬 HTTP API · GET"]
    API --> LIST["사업장·설비별 이벤트 목록"]
    ASK["한영 질문"] --> AGENT["제조 에이전트"] --> MCP["MCP 클라이언트"] -->|stdio| TOOLS["읽기 전용 도구 5개"]
    AGENT --> DRAFT["로컬 LLM 근거 선택"] --> VERIFY["출처 검증과 초안 조립"] --> HUMAN["담당자 검토"]
    TOOLS -->|기본 조회 서비스| V
    TOOLS -->|로컬 API 연결 시| JS["JavaScript SDK"] --> API
    PY["Python SDK"] --> API
    API --> DETAIL["측정 근거와 조회 시각까지의 점검 결과"]
```

[Run the offline queries / 조회 방법](../../knowledge/graph/README.md). [Local API / 로컬 API](../../api/evidence/README.md) · `npm run evidence:serve`. [MCP tools / 조회 도구](../../mcp/evidence/README.md). Live service integrations remain planned.

## Offline analyzer comparison · 오프라인 분석기 비교

```mermaid
flowchart LR
    A["정상 학습 40건"] --> B["특징 표준화 · 5-NN"]
    C["정상 검증 20건"] --> D["거리 임계값 설정"]
    B --> D
    E["같은 평가 신호 40건"] --> F["ML 이상 탐지"]
    D --> F
    E --> G["기존 진동 규칙"]
    F --> H["감지·미탐·오탐과 불일치 사례"]
    G --> H
```

[Compare both analyzers / 비교 실험](anomaly/README.md). The pump handover flow continues to use vibration rules.

## Optional REST lookup · 선택형 MES·ERP 조회

```mermaid
flowchart LR
    H["Report JSON"] --> A["Site binding"]
    A -->|GET| M["MES lots"]
    A -->|GET| E["ERP reservations"]
    M & E --> T["Capture-time evidence"]
    T --> R["Updated report copy"]
```

[REST setup / 연동 안내](../../adapters/mes-erp/README.md) · Tested with local synthetic HTTP endpoints only. 기존 흐름과 별도로 실행하며 실서버 연동은 미검증입니다.

## Proposed integrations · 확장 계획

```mermaid
flowchart LR
    S[Sensor] -.-> M[MQTT] --> N[Node-RED]
    A[AAS / BaSyx] -->|Bearing specification| N
    N --> T[InfluxDB] --> G[Grafana]
    T -.-> ML[Live anomaly detection]
    A -.-> K[Live knowledge graph service]
    O[Ontology] -.-> K
    W[Maintenance records] -.-> K
    P["MES · production lots"] -.-> K
    I["ERP · parts availability"] -.-> K
    K -.-> R["Live evidence service"]
    R -.-> E[Manufacturing agent with live data]
    T -.-> R
    ML -.-> R
    U[Operator question] -.-> E
    E -.-> L[LLM draft] -.-> H[Human review]
    G -.-> H
```

Dashed lines show future integrations. The same rules run with embedded data or read-only BaSyx lookups. The simulator uses the same specification as the analysis, so these checks demonstrate data flow only.

점선은 향후 연동 계획입니다. 현재는 로컬 JSON 또는 BaSyx에서 사양을 읽습니다. MQTT 수신은 모의 파형으로 검증했습니다. 모의 신호 생성과 분석에 같은 사양을 사용하므로 실제 설비의 진단 정확도는 별도로 검증해야 합니다.
