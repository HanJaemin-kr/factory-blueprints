# Pump handover · 펌프 인수인계

## Local example · 현재 실행 경로

~~~mermaid
flowchart LR
    S["Simulated pump · 모의 펌프"] --> V["Vibration analysis · 진동 분석"]
    V --> H["Service at capture time · 측정 시점 정비 이력"]
    H --> R["Shift report · 교대 보고서"]
~~~

## Planned connections · 확장 계획

~~~mermaid
flowchart LR
    M["Sensor / MQTT"] --> V["Node-RED"]
    A["AAS / BaSyx"] --> V
    V --> T["Time series"]
    T --> G["Grafana"]
    T --> D["ML"]
    A --> K["Equipment and fault knowledge graph"]
    K --> L["LLM agent"]
    D --> L
    L --> R["Human review"]
~~~
