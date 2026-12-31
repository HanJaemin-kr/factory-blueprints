# Factory Blueprints

[English](README.md) · [실행 방법](#실행-방법) · [개발 순서](#개발-순서) · [기여 시작하기](#기여-시작하기)

**다른 공장의 데이터를 연결해도 같은 제조 질문에 답할 수 있을까요?** Factory Blueprints는 설비 데이터와 제조 지식을 여러 현장에서 재사용할 수 있도록 실행 예제, 샘플 데이터, 설계 근거와 테스트를 공유합니다.

첫 예제는 펌프 교대 인수인계입니다. 장기 목표는 자산 관리 셸(AAS)과 온톨로지를 바탕으로 설비·생산·재고 기록을 연결하고, 개발자가 공통 인터페이스로 진단 도구와 AI 서비스를 만드는 것입니다.

![공장 목표 구조. 펌프 설비의 AAS, 생산 라인의 MES, 창고의 ERP, 정비실의 CMMS와 AI 관제실이 연결된다.](docs/images/factory-overview.png)

*공장 전체 구상 · 설비 사양(AAS), 생산 작업(MES), 재고(ERP), 정비 이력(CMMS)을 연결해 AI가 담당자의 판단을 돕는 것이 목표입니다.*

## 현재 구현 · 01부터 11-C까지

**진동이 커진 펌프에는 측정 당시 어떤 베어링이 달려 있었고, 직전에 어떤 정비를 했을까요?**

![펌프와 모터를 연결한 조립체. 베어링 하우징 위의 주황색 진동 센서와 축을 지지하는 볼 베어링의 확대 단면.](docs/images/pump-assembly.png)

주황색 센서는 펌프의 베어링 하우징에서 진동을 감지합니다. 확대 원은 축을 지지하는 볼 베어링입니다. 그림에서는 내부 구조를 보여주기 위해 커플링 덮개를 생략했습니다.

두 가상 펌프가 같은 모델의 베어링을 서로 다른 속도로 구동합니다. 기본 예제는 로컬 JSON을 사용합니다. MQTT 수신과 Eclipse BaSyx 조회는 각각 선택할 수 있습니다. 실물 설비의 진단 정확도는 아직 검증하지 않았습니다.

<details>
<summary>직접 입력과 MQTT 경로 비교</summary>

```mermaid
flowchart TD
    I["설비·측정 위치·신호 선택"] --> R["측정 당시 베어링 조회"]
    A["AAS · JSON / BaSyx"] --> R
    M["MQTT · 검증한 진동 파형"] --> R
    R -->|직접 입력| S["모의 파형 생성"]
    R -->|MQTT| V["Node-RED · 진동 분석"]
    S --> V
    V --> W["모의 CMMS · 진행 작업과 완료 이력"]
    W --> P["모의 MES · 생산 작업지시와 LOT 조회"] --> I2["모의 ERP · 교체용 베어링 재고 조회"] --> D["Shift report · Debug"]
    classDef source fill:#e8f1ff,stroke:#4774aa,color:#12375f
    classDef result fill:#dcf6ed,stroke:#168069,color:#08473b
    class I,A,M source
    class R,D result
```

</details>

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

### 한 건의 측정값 따라가기

아래는 MQTT와 BaSyx를 함께 사용한 `pump-01` 충격 신호 예제입니다. 파형은 1초 분량의 모의 데이터 중 일부입니다.

![pump-01의 MQTT 모의 파형을 검증하고 BaSyx에서 BearingA를 조회한 뒤 90 Hz 외륜 이상 징후와 커플링 점검 WO-102를 인수인계 기록에 표시한다.](docs/images/flow.ko.png)

[구조도와 확장 계획](blueprints/pump-handover/architecture.md) · [AAS 샘플](blueprints/pump-handover/aas.json)

AAS 샘플이나 조회 코드를 바꿨다면 저장소 루트에서 `node blueprints/pump-handover/sync-flow.js`로 플로우에 반영한 뒤 `npm test`로 확인합니다. 첫 실행 이후에는 기존 편집 내용을 유지합니다. 예제를 다시 불러오려면 Node-RED를 종료하고 `.runtime/flows.json`을 다른 위치에 백업해 옮긴 뒤 재시작하세요.

모든 데이터는 가상입니다. 진단 결과는 점검을 돕는 참고 자료입니다. 로컬 개발 환경에서 실행하고 Ctrl+C로 종료하세요. 편집기 변경은 `.runtime/flows.json`에 저장됩니다.

## MQTT 진동 데이터 수집

저장소 루트에서 Docker Desktop을 실행한 상태로 아래 명령을 사용합니다. 이전 플로우가 남아 있으면 먼저 위 안내에 따라 백업하고 최신 예제를 불러오세요.

```powershell
docker compose up -d mqtt
npm start
```

1. Node-RED에서 **Start MQTT** 버튼을 누르고 **Pump MQTT**가 연결될 때까지 기다립니다.
2. 두 번째 터미널에서 저장소 루트로 이동한 뒤 아래 명령을 실행합니다.

```powershell
node blueprints/pump-handover/publish.js pump-01 baseline
node blueprints/pump-handover/publish.js pump-02 impacts
```

3. **Shift report**에서 `inputSource`가 `mqtt`인지 확인합니다. 예제 발행기가 만든 신호라 `simulated`는 `true`입니다. 첫 번째는 소견이 없고 두 번째는 72 Hz에서 외륜 이상 징후가 나타납니다.
4. **Stop MQTT**로 구독을 종료합니다. 브로커만 정지하려면 `docker compose stop mqtt`를 사용합니다.

브로커는 이 PC의 11883 포트에서 인증 없이 동작하는 실습용입니다. 현장에 연결할 때는 [메시지 규격](blueprints/pump-handover/README.md#mqtt-input)을 확인하세요. BaSyx와 함께 시험할 때는 두 서비스를 켜고 아래 환경 변수를 설정한 뒤 Node-RED를 한 번만 실행합니다.

보고서의 `measurement`에서 [이벤트 ID와 측정 시각, 장착 기록](contracts/measurement.example.json)을 확인하세요. 최근 32건의 발행 ID를 메모리에서 비교해 중복 보고서를 걸러냅니다. 발행기를 다시 실행하면 새 측정 ID를 부여합니다.

<a id="basyx"></a>
## 모터 구동측과 반구동측 비교

같은 플로우에서 **motor-01 DE**와 **motor-01 NDE**의 **Baseline**과 **Bearing impacts**를 각각 실행합니다. 두 위치 모두 1,500 rpm으로 회전하며 충격 신호에서만 외륜 이상 징후가 나타납니다.

| 위치 | 측정 위치 ID | 장착 기록 / 모델 | 예상 외륜 주파수 | 정비 이력 |
| --- | --- | --- | --- | --- |
| 구동측(DE) | `motor-de-radial` | FitDE / BearingA | 90 Hz | WO-201 |
| 반구동측(NDE) | `motor-nde-radial` | FitNDE / BearingB | 100 Hz | WO-202 |

축은 초당 25회 회전합니다. 구동측은 25 × 3.6, 반구동측은 25 × 4.0으로 예상 주파수가 달라집니다. 반구동측의 정비가 더 최근이더라도 구동측 보고서에는 WO-201이 표시됩니다.

MQTT를 시작한 뒤 아래 두 신호를 같은 토픽 `plant/line-1/motor-01/vibration`으로 보냅니다. 모터의 측정 위치가 누락되거나 등록되지 않은 경우 조회를 중단합니다.

~~~sh
node blueprints/pump-handover/publish.js motor-01 impacts motor-de-radial
node blueprints/pump-handover/publish.js motor-01 impacts motor-nde-radial
~~~

저장 모드에서는 `npm run influx:read -- motor-01`로 `measurement.measurementPointId`와 `lastService.workOrder`를 비교하세요.

## Eclipse BaSyx 서버에서 사양 읽기

기본 실행은 로컬 JSON을 사용합니다. Docker Desktop에서 서버 모드를 시험하려면 기존 Node-RED를 종료한 후 저장소 루트의 PowerShell에서 실행합니다. 이전 버전의 플로우가 있다면 위 안내대로 백업한 뒤 새 플로우를 불러오세요.

```powershell
docker compose up -d basyx
(Invoke-RestMethod http://127.0.0.1:18081/shells).result.idShort
```

서버가 준비될 때까지 몇 초 걸릴 수 있습니다. 두 번째 명령에서 Pump01과 Pump02가 보이면 같은 창에서 실행합니다.

```powershell
$env:BASYX_URL = "http://127.0.0.1:18081"
npm test
npm start
```

**Shift report**의 `bearingSource`가 `basyx`인지 확인하세요. 서버 모드는 저장소의 `settings.js`가 필요합니다. 조회에 실패하면 해당 분석을 중단하며 Debug 탭에서 오류를 확인할 수 있습니다. 서버는 메모리에 예제 데이터를 보관하므로 재시작하면 원본으로 돌아갑니다.

Ctrl+C로 Node-RED를 종료한 후 아래 명령으로 서버를 정리하고 기본 모드로 돌아갑니다.

```powershell
Remove-Item Env:BASYX_URL
docker compose down
```

[플로우 파일](blueprints/pump-handover/flows.json) · [센서 연결과 설계 근거](blueprints/pump-handover/README.md)

## InfluxDB 저장과 조회 · 선택 사항

기본 실행은 DB 없이 동작합니다. 저장을 시험하려면 Node-RED를 종료하고 최신 플로우를 불러오세요. Docker를 실행하고 저장소 루트에서 아래 명령을 실행합니다. 첫 줄은 최초 한 번만 실행하세요. 이미 생성한 `.env.influx`는 로컬 관리자 암호와 토큰이 들어 있으므로 보관하고 공유하지 마세요.

~~~sh
npm run influx:init
docker compose --env-file .env.influx -p factory-step10 up -d --wait influx
npm run start:influx
~~~

**pump-01**의 **Baseline**과 **Bearing impacts**를 한 번씩 실행한 뒤 다른 터미널에서 아래 명령으로 확인합니다. 첫 명령은 측정 시각 기준 최근 20건을 조회합니다. 두 보고서의 `capturedAt`은 같고 `eventId`는 달라야 합니다. 두 번째 명령은 같은 DB에 테스트 데이터를 추가하므로 Node-RED를 먼저 종료하세요.

~~~sh
npm run influx:read -- pump-01
npm run test:influx
~~~

저장 모드에서는 쓰기가 성공해야 보고서가 출력됩니다. 실패하면 Debug에서 원인을 확인하고 같은 이벤트를 다시 보내세요. 종료 시 `docker compose --env-file .env.influx -p factory-step10 stop influx`로 데이터를 보존합니다. [저장 규칙과 제약](contracts/README.md#한국어)을 확인하세요.

## Grafana에서 측정 추세와 정비 이력 확인

위 InfluxDB 설정으로 `.env.influx`를 만든 뒤 실행하세요. `npm run grafana:init`은 최초 한 번만 실행합니다. `.env.grafana`에는 데모 버킷 읽기 전용 토큰과 Grafana 관리자 암호가 들어 있습니다. 두 파일 모두 공유하지 마세요. 로컬 PC에서는 로그인 없이 데모 버킷을 조회할 수 있으므로 모의 데이터 전용으로 사용하세요.

~~~sh
docker compose -p factory-step10 --env-file .env.influx up -d --wait influx
npm run grafana:init
npm run grafana:seed
docker compose -p factory-step10 --env-file .env.influx up -d grafana
npm run test:grafana
~~~

[Grafana 열기](http://127.0.0.1:13000/d/factory-handover/overview)에서 **Asset / point**를 바꾸며 펌프 두 대와 모터 양쪽을 비교하세요. 첫 화면은 2026년 5월 12일 UTC 09시 한 시간입니다. 기존 버튼 예제는 UTC 08시가 포함되도록 시간 범위를 바꿔 확인합니다.

![모터 구동측의 보고서 10건, 소견 7건, 비어 있는 5분 구간 2개와 정비 이력 WO-201](docs/images/grafana.png)

- 파란 선은 외륜 주파수에서 배경 대비 신호 비율의 5분 평균입니다. 녹색 막대는 같은 구간의 보고서 수입니다. 09시 25분과 30분은 의도적으로 비웠습니다. 결측만으로 센서 고장을 판단할 수 없습니다.
- **Shift evidence**의 이벤트 ID를 아래 **Source reports**에서 찾으세요. **Report** 셀에 마우스를 올리고 눈 아이콘을 누르면 진단 근거와 경고가 담긴 원본 JSON이 열립니다. 두 표는 각각 최근 100건까지 표시합니다.
- 예제는 브로커 없이 MQTT 입력 경로에 모의 파형을 보내 40건을 저장합니다. 같은 예제를 다시 실행해도 중복 저장되지 않습니다. 검증은 해당 시간대에 예제만 있는 상태를 가정합니다.

종료할 때는 `docker compose -p factory-step10 --env-file .env.influx stop grafana influx`를 실행합니다.

## 모의 MES에서 생산 LOT 조회

2026년 5월 12일 08시 UTC에 **pump-01**은 **PO-501 / LOT-A**, **pump-02**는 **PO-504 / LOT-E**에 배정됩니다. 같은 라인에서도 설비별 작업이 다릅니다. **Shift report**에서 생산 기록 `production.match`와 정비 작업지시 `lastService.workOrder`를 따로 확인하세요.

[모의 MES 기록](blueprints/pump-handover/mes.json)을 읽기만 합니다. Node-RED나 DB 없이 저장소 루트에서 실행할 수 있습니다.

~~~sh
npm run mes:lookup -- pump-01 2026-05-12T08:30:00Z
npm run mes:lookup -- pump-01 2026-05-12T09:15:00Z
npm run mes:lookup -- pump-01 2026-05-12T09:45:00Z
~~~

| 측정 시각(UTC) | `production.status` | pump-01 조회 결과 |
| --- | --- | --- |
| 08시 30분 | `matched` | PO-501 유지, LOT-A에서 LOT-B로 전환 |
| 09시 15분 | `unmatched` | 조회 범위 안에 일치하는 기록 없음 |
| 09시 45분 | `ambiguous` | PO-502 / LOT-C와 PO-503 / LOT-D가 겹쳐 두 후보를 유지 |
| 10시 정각 | `outside-coverage` | 샘플 조회 범위 종료 |

사업장·라인·설비와 측정 시각을 사용하며 작업 시작 시각은 포함하고 종료 시각은 제외합니다. 한 건만 일치할 때 `match`를 채웁니다. 여러 건이면 `candidates`를 확인하세요. 생산 기록이 비어 있어도 진동 보고서는 유지됩니다. 기록 공백만으로 라인 정지를, 진동 소견만으로 LOT 불량을 판정할 수 없습니다.

## 모의 ERP에서 베어링 재고 조회

**교체용 베어링이 창고에 있어도 전량 예약되어 있으면 가용 수량은 0개입니다.** 인수인계 보고서의 `inventory`에서 측정 시점의 재고를 확인하세요. [모의 ERP](blueprints/pump-handover/erp.json)는 사업장별 창고 한 곳을 가정합니다. 같은 품목을 쓰는 설비들은 재고를 공유하므로 보고서별 수량을 합산하지 마세요.

| 측정 시각(UTC) | 설비와 측정 위치 | 품목 | 보유 | 예약 | 가용 |
| --- | --- | --- | ---: | ---: | ---: |
| 5월 12일 08시 | 펌프 01 | BRG-A | 8 | 5 | 3 |
| 5월 12일 08시 | 모터 반구동측 | BRG-B | 2 | 2 | 0 |
| 5월 13일 09시 | 펌프 01 베어링 교체 직후 | BRG-B | 4 | 1 | 3 |

저장소 루트에서 별도 서버 없이 세 예제를 실행할 수 있습니다.

~~~sh
npm run erp:lookup -- pump-01 2026-05-12T08:00:00Z
npm run erp:lookup -- motor-01 2026-05-12T08:00:00Z motor-nde-radial
npm run erp:lookup -- pump-01 2026-05-13T09:00:00Z
~~~

AAS 장착 이력에서 찾은 `bearing.specificationId`로 ERP 품목을 조회합니다. `snapshotId`와 `reservationIds`로 계산 근거를 확인하세요. `available`이 `null`이면 재고 기록 누락, 중복, 초과 예약 등의 이유로 수량을 확정할 수 없습니다. 이 예제는 과거 재고만 조회하며 예약·출고·구매를 실행하지 않습니다.

## 모의 CMMS 정비 작업지시와 완료 이력

**베어링 교체 작업지시가 발행된 시각과 실제 교체가 완료된 시각은 다릅니다.** 펌프 01의 5월 12일 08시 보고서에서 MES 생산 작업은 PO-501, CMMS 교체 지시는 WO-104, 가장 최근에 끝난 정비는 WO-102입니다. 취소된 WO-105는 완료 이력에서 제외됩니다.

| 측정 시각(UTC) | WO-104 상태 | 최근 완료 정비 | 장착 베어링 |
| --- | --- | --- | --- |
| 5월 12일 08시 | 접수 | WO-102 커플링 점검 | BearingA |
| 5월 13일 08시 | 진행 중 | WO-102 커플링 점검 | BearingA |
| 5월 13일 09시 | 완료 | WO-104 베어링 교체 | BearingB |

저장소 루트에서 [모의 CMMS 기록](blueprints/pump-handover/cmms.json)을 읽기 전용으로 조회합니다. 아래 명령은 정비 이력을 출력합니다. 장착 베어링은 Node-RED 보고서의 `bearing`에서 확인하세요.

~~~sh
npm run cmms:lookup -- pump-01 2026-05-12T08:00:00Z
npm run cmms:lookup -- pump-01 2026-05-13T08:00:00Z
npm run cmms:lookup -- pump-01 2026-05-13T09:00:00Z
~~~

`maintenance.openOrders`는 접수와 진행 중인 작업, `completed`는 완료 이력, `cancelled`는 취소 이력입니다. 측정 이후에 시작하거나 끝난 시각은 표시하지 않습니다. 가장 최근 완료 시각이 같은 작업이 두 건 이상이면 `lastService`는 `null`이며 `maintenance.completed`에서 후보를 확인할 수 있습니다.

## 개발 순서

**2단계 예제를 구현했습니다.** 09-B부터 09-D까지 [측정 데이터 규격 v1.0](contracts/README.md#한국어)을 적용했습니다. 10번에서 InfluxDB 저장과 조회를 추가했습니다. 10-A에서 모터 양쪽에 같은 분석기를 적용했습니다. 11번은 Grafana에서 측정 추세와 결측을 보여줍니다. 11-A에서 모의 MES 생산 작업과 LOT를 연결했습니다. 11-B에서 모의 ERP 가용 재고를 조회합니다. 11-C에서 CMMS 정비 작업지시와 완료 시각을 연결했습니다. 다음은 **11-D 설비 코드와 시간대가 다른 두 현장 매핑**입니다.

| 단계 | 세부 순서 | 주제 | 검증 목표 |
| --- | --- | --- | --- |
| 1 | [01 – 09](docs/ROADMAP.ko.md#phase-1) | 펌프 인수인계 | 진동 소견과 측정 당시 최근 정비 기록을 재현합니다. |
| 2 | [09-A – 11](docs/ROADMAP.ko.md#phase-2) | 공통 규격과 재사용 | 서로 다른 측정값을 보존하고 모터에서도 분석기를 재사용합니다. |
| 3 | [11-A – 11-E](docs/ROADMAP.ko.md#phase-3) | 생산·정비·재고 연결 | 측정 당시 생산 LOT와 가용 부품을 조회합니다. |
| 4 | [12 – 14-A](docs/ROADMAP.ko.md#phase-4) | 제조 지식 체계 | 정답이 있는 현장 질문으로 지식 관계를 검증합니다. |
| 5 | [15 – 18-A](docs/ROADMAP.ko.md#phase-5) | 분석과 산업 AI | AI 설명을 규칙 기반 보고서와 원본 기록에 대조합니다. |
| 6 | [19 – 24](docs/ROADMAP.ko.md#phase-6) | 개발 생태계 확장 | 외부 팀이 핵심 코드 수정 없이 연동을 추가하도록 합니다. |

[단계별 작업·완료 기준·순서를 바꾼 이유](docs/ROADMAP.ko.md)

### 목표 구조 · 향후 계획

**진동이 커졌을 때 어떤 LOT를 생산했고, 교체할 부품은 사용할 수 있었을까요?** 먼저 생산관리(MES), 전사적 자원관리(ERP), 설비보전관리(CMMS)의 샘플 기록을 읽기 전용으로 연결합니다. 실제 MES·ERP 연동은 22번에서 다룹니다.

![현재 실행되는 펌프 인수인계 경로는 초록색 실선, 현장 센서·시계열·지식 그래프·AI 연동 계획은 파란색 점선으로 표시한 구조도.](docs/images/architecture.ko.png)

초록색 실선은 현재 실행 경로, 파란색 점선은 펌프 예제의 확장 계획입니다. 아래 도식에서 생산·재고 기록이 추가되는 위치를 확인할 수 있습니다.

<details>
<summary>MES·ERP·CMMS와 지식 그래프 연결 구조</summary>

```mermaid
flowchart TD
    A["센서 이벤트와 AAS"] --> C["현장별 매핑과 공통 식별자"]
    M["MES · 생산 작업과 LOT"] --> C
    E["ERP · 품목과 재고"] --> C
    W["CMMS · 정비 작업"] --> C
    C -->|측정값| T["InfluxDB · 시계열"] --> D["Grafana"]
    C --> K["지식 그래프 · 기록 연결"]
    O["온톨로지 · 장비, 고장, 진단"] --> K
    T --> ML["머신러닝 · 이상 점수"]
    ML --> R
    T --> R["읽기 전용 근거 조회 API"]
    K --> R
    R --> L["에이전트 조회와 LLM 초안"] --> H["담당자 검토"]
    D --> H
    classDef source fill:#e8f1ff,stroke:#4774aa,color:#12375f
    classDef knowledge fill:#dcf6ed,stroke:#168069,color:#08473b
    classDef analysis fill:#f1eaff,stroke:#7653ac,color:#41236b
    class A,M,E,W source
    class O,K,H knowledge
    class ML,L analysis
```

</details>

온톨로지는 장비·고장·진단·정비 관계의 의미를 정의합니다. 지식 그래프는 그 관계로 실제 기록을 연결합니다. AI가 제시한 가설과 근거는 담당자가 검토합니다.

## 기여 시작하기

코드 없이도 [사례 양식](.github/ISSUE_TEMPLATE/blueprint.md)에 현장 질문, 공개 가능한 가상 입력, 기대 결과를 남길 수 있습니다. 아래는 제안 과제입니다.

| 관심 분야 | 첫 과제 | 확인 방법 |
| --- | --- | --- |
| 설비보전 | 정비 이력이 없는 펌프 제시 | 최근 작업이 비어 있어야 함 |
| 데이터 연동 | 같은 MQTT 메시지를 세 번 보낸 예시 작성 | 측정은 한 건으로 집계 |
| 생산관리 | LOT 전환 시각에 측정한 CSV 예시 작성 | 어느 LOT에 속하는지 근거 명시 |

[기여 방법](CONTRIBUTING.md) · [모든 예제의 공통 양식](blueprints/TEMPLATE.md) · [MIT 라이선스](LICENSE)
