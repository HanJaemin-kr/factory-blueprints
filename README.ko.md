# Factory Blueprints

[English](README.md) · [실행 방법](#실행-방법) · [한계](#한계) · [단계별 안내](docs/GUIDE.ko.md) · [개발 순서](#개발-순서)

**펌프 진동이 커졌을 때 어떤 베어링이 달려 있었고, 어느 LOT를 생산 중이었고, 예비품은 있었을까요?**

답은 여러 시스템에 흩어져 있고 시간이 지나면 바뀝니다. Factory Blueprints는 설비(AAS)·생산(MES)·재고(ERP)·정비(CMMS) 기록을 **측정한 그 시각 기준으로** 연결하고, 모든 문장에 출처를 남깁니다.

![펌프와 모터를 연결한 조립체. 베어링 하우징 위의 주황색 진동 센서와 축을 지지하는 볼 베어링의 확대 단면.](docs/images/pump-assembly.png)

샘플 데이터에 질문해 보세요.

```sh
npm run agent:ask -- "진동 이상과 생산 LOT, 재고는?" --event demo-pump-01-0730
```

```text
진동 이상과 생산 LOT, 재고는?
모의 측정 · factory-01 · pump-01 · pump-bearing-radial · 2026-05-12T07:30:00.000Z · demo-pump-01-0730
점검 조회 기준 2026-05-12T07:30:00.000Z
- 측정 당시 장착 부품은 BR-001입니다.
- BR-001 외륜 이상 의심 · BPFO 90 Hz
- 조회 시각까지 이 가설에 연결된 점검 결과가 없습니다.
- 측정 당시 작업지시 · WO-105 (open), WO-102 (completed), WO-101 (completed)
- 생산 배정 · PO-501 / LOT-A
- MRO-01 · BRG-A · 보유 8, 예약 5, 가용 3 EA
- 동일 사양의 다른 설비 · pump-02 (Fit01), motor-01 (FitDE)
생산 배정만으로 품질 영향이나 가동 중단을 판단할 수 없습니다.
MCP · list_events → get_event_evidence
```

`--review-as-of 2026-05-13T09:00:00Z`를 붙이면 이후 점검 WO-104가 추가되고, LOT와 재고는 측정 당시 값 그대로입니다.

## 실행 방법

Node.js 24와 npm을 준비한 후 아래 명령을 실행하세요.

```sh
git clone https://github.com/HanJaemin-kr/factory-blueprints.git
cd factory-blueprints
npm ci --ignore-scripts
npm start
```

1. [Node-RED](http://127.0.0.1:1888)에서 오른쪽 **Debug** 탭을 엽니다.
2. 펌프별로 **Baseline**과 **Bearing impacts** 왼쪽 버튼을 누릅니다.
3. **Shift report**의 `bearing`, `findings`, `lastService`, `maintenance`, `production`, `inventory`를 펼쳐 비교합니다.

| 펌프 | 회전수 | 베어링 | 예상 외륜 결함 주파수 | 최근 정비 |
| --- | --- | --- | --- | --- |
| pump-01 | 1,500 rpm | BearingA | 90 Hz | WO-102 커플링 점검 |
| pump-02 | 1,200 rpm | BearingA | 72 Hz | WO-103 축 정렬 |

두 펌프 모두 기준 신호의 소견 목록은 비어 있고 충격 신호에만 `outer-race`가 나타납니다. 예상 주파수는 초당 회전수에 공통 베어링의 외륜 결함 차수 3.6을 곱한 값입니다. 첫 번째 펌프의 베어링 교체는 측정 다음 날이라 분석에 반영하지 않습니다.

## 한계

- **모든 데이터는 가상입니다.** 실제 설비에서의 진단 정확도는 평가하지 않았습니다.
- MES·ERP 어댑터는 로컬 모의 서버로만 시험했습니다. 실제 제조사 시스템은 미검증입니다.
- 질문 에이전트는 LLM이 아니라 [예문](agents/manufacturing/intents.json)과 표현을 비교합니다. 낯선 표현은 놓칠 수 있습니다.
- 선택 사항인 로컬 LLM은 [인수인계 초안](agents/handover/README.md#한국어)의 강조 항목만 고릅니다. 문장은 모두 템플릿이 만듭니다.
- 소견은 점검이 필요하다는 신호입니다. 고장, LOT 불량, 라인 정지를 확정하지 않습니다.

## 들어 있는 것

| 살펴볼 내용 | 명령 | 안내 |
| --- | --- | --- |
| 소견이 생산에 미칠 수 있는 영향 | `npm run impact:demo` | [생산 영향 검토](docs/GUIDE.ko.md#생산-영향-검토) |
| 코드와 시간대가 다른 두 사업장 | `npm run sites:compare` | [두 사업장 비교](docs/GUIDE.ko.md#두-사업장의-같은-시각-비교) |
| 지식 그래프의 관계 | `npm run graph:query` | [그래프](knowledge/graph/README.md#한국어) |
| 진동 규칙과 ML 이상 탐지 비교 | `npm run anomaly:compare` | [비교 실험](blueprints/pump-handover/anomaly/README.md#한국어) |
| AI 에이전트용 읽기 전용 도구 | `npm run mcp:demo` | [MCP](mcp/evidence/README.md#한국어) |
| MES·ERP REST 어댑터 | `npm run systems:demo` | [어댑터](adapters/mes-erp/README.md#한국어) |

MQTT, BaSyx, InfluxDB, Grafana는 선택 사항입니다. [단계별 안내](docs/GUIDE.ko.md)를 보거나 [카탈로그](catalog/README.md#한국어)에서 검색하세요.

## 개발 순서

01부터 22까지 실행할 수 있습니다. 다음은 **23 산업별 사례 확장**입니다.

| 단계 | 세부 순서 | 주제 | 검증 목표 |
| --- | --- | --- | --- |
| 1 | [01 – 09](docs/ROADMAP.ko.md#phase-1) | 펌프 인수인계 | 진동 소견과 측정 당시 최근 정비 기록을 재현합니다. |
| 2 | [09-A – 11](docs/ROADMAP.ko.md#phase-2) | 공통 규격과 재사용 | 서로 다른 측정값을 보존하고 모터에서도 분석기를 재사용합니다. |
| 3 | [11-A – 11-E](docs/ROADMAP.ko.md#phase-3) | 생산·정비·재고 연결 | 측정 당시 생산 LOT와 가용 부품을 조회합니다. |
| 4 | [12 – 14-A](docs/ROADMAP.ko.md#phase-4) | 제조 지식 체계 | 정답이 있는 현장 질문으로 지식 관계를 검증합니다. |
| 5 | [15 – 18-A](docs/ROADMAP.ko.md#phase-5) | 분석과 산업 AI | AI 설명을 규칙 기반 보고서와 원본 기록에 대조합니다. |
| 6 | [19 – 24](docs/ROADMAP.ko.md#phase-6) | 개발 생태계 확장 | 외부 팀이 핵심 코드 수정 없이 연동을 추가하도록 합니다. |

[단계별 작업·완료 기준·순서를 바꾼 이유](docs/ROADMAP.ko.md)

## 기여 시작하기

코드 없이도 [사례 양식](.github/ISSUE_TEMPLATE/blueprint.md)에 현장 질문, 공개 가능한 가상 입력, 기대 결과를 남길 수 있습니다. 아래는 제안 과제입니다.

| 관심 분야 | 첫 과제 | 확인 방법 |
| --- | --- | --- |
| 설비보전 | 정비 이력이 없는 펌프 제시 | 최근 작업이 비어 있어야 함 |
| 데이터 연동 | 같은 MQTT 메시지를 세 번 보낸 예시 작성 | 측정은 한 건으로 집계 |
| 생산관리 | LOT 전환 시각에 측정한 CSV 예시 작성 | 어느 LOT에 속하는지 근거 명시 |

[기여 방법](CONTRIBUTING.md) · [모든 예제의 공통 양식](blueprints/TEMPLATE.md) · [MIT 라이선스](LICENSE)
