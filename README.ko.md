# Factory Blueprints

[English](README.md) · [Blueprint 검색](catalog/README.md#한국어) · [실행 방법](#실행-방법) · [개발 순서](#개발-순서) · [기여 시작하기](#기여-시작하기)

**다른 공장의 데이터를 연결해도 같은 제조 질문에 답할 수 있을까요?** Factory Blueprints는 설비 데이터와 제조 지식을 여러 현장에서 재사용할 수 있도록 실행 예제, 샘플 데이터, 설계 근거와 테스트를 공유합니다.

첫 예제는 펌프 교대 인수인계입니다. 장기 목표는 자산 관리 셸(AAS)과 온톨로지를 바탕으로 설비·생산·재고 기록을 연결하고, 개발자가 공통 인터페이스로 진단 도구와 AI 서비스를 만드는 것입니다.

![공장 목표 구조. 펌프 설비의 AAS, 생산 라인의 MES, 창고의 ERP, 정비실의 CMMS와 AI 관제실이 연결된다.](docs/images/factory-overview.png)

*공장 전체 구상 · 설비 사양(AAS), 생산 작업(MES), 재고(ERP), 정비 이력(CMMS)을 연결해 AI가 담당자의 판단을 돕는 것이 목표입니다.*

## 현재 구현 · 01부터 22까지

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
    W --> P["모의 MES · 생산 작업지시와 LOT 조회"] --> I2["모의 ERP · 교체용 베어링 재고 조회"]
    I2 --> REV["생산 영향 검토"] --> D["Shift report · Debug"]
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

## 두 사업장의 같은 시각 비교

두 공장의 펌프가 모두 `pump-01`로 등록돼 있습니다. 설비를 식별할 때는 사업장 ID를 함께 사용합니다. 저장소 루트에서 의존성을 설치한 뒤 아래 명령으로 Node-RED의 두 시나리오를 비교하세요. Docker나 외부 서버가 필요 없습니다.

~~~sh
npm run sites:compare
~~~

| 사업장 | 현장 코드 | 5월 12일 현지 시각 | 외륜 주파수 | LOT | 가용 수량 | 최근 완료 정비 |
| --- | --- | --- | --- | --- | --- | --- |
| factory-01 | P-101 | 17시 (UTC+09) | 90 Hz | LOT-A | 3 | WO-102 |
| factory-02 | B-P07 | 03시 (UTC−05) | 100 Hz | WEST-01 | 4 | MT-91 |

두 입력의 `measurement.capturedAt`은 모두 `2026-05-12T08:00:00.000Z`입니다. Node-RED에서는 **factory-01 / P-101 impacts**와 **factory-02 / B-P07 impacts**를 실행하고 `siteMapping`에서 원본 코드와 시각, AAS 식별자를 확인하세요.

[첫 사업장](blueprints/pump-handover/site.json)과 [두 번째 사업장](blueprints/pump-handover/factory-02.json)의 형식 차이는 [변환 코드](blueprints/pump-handover/sites.js)에서 처리합니다. 두 번째 사업장의 현지 기록은 고정 시차를 사용합니다. 일광 절약 시간 전환은 다루지 않습니다.

**Start MQTT**를 누른 뒤 두 메시지를 발행할 수도 있습니다.

~~~sh
node blueprints/pump-handover/publish.js P-101 impacts pump-bearing-radial factory-01
node blueprints/pump-handover/publish.js B-P07 impacts pump-bearing-radial factory-02
~~~

저장 모드에서는 `npm run influx:read -- pump-01 factory-02`로 두 번째 사업장을 조회하세요. 기존 Grafana 예제는 첫 사업장에 한정됩니다.

## 생산 영향 검토

**진동 소견이 나타난 순간에 어느 작업을 확인해야 할까요?** 서버 없이 아래 명령으로 모의 신호 7건을 비교하세요. 두 번째 명령은 이벤트 ID, 생산 구간, 정비 작업지시, 재고와 확인 항목도 출력합니다.

~~~sh
npm run impact:demo
npm run impact:demo -- --details
~~~

| 5월 12일 UTC | 사례 | `impact.status` | 검토 대상 |
| --- | --- | --- | --- |
| 08시 | 펌프 01 기준 신호 | `no-finding` | 소견이 없어 후보를 만들지 않음 |
| 08시 | 첫 사업장 P-101 충격 | `review` | PO-501 / LOT-A |
| 08시 | 두 번째 사업장 B-P07 충격 | `review` | JOB-81 / WEST-01 |
| 08시 | 모터 반구동측 충격 | `review` | PO-501 / LOT-A, 교체용 가용 재고 0개 |
| 08시 30분 | LOT 전환 | `review` | PO-501 / LOT-B |
| 09시 15분 | 생산 기록 공백 | `unresolved` | 작업 배정과 기록 범위 확인 |
| 09시 45분 | 작업 중복 | `ambiguous` | PO-502 / LOT-C와 PO-503 / LOT-D 모두 확인 |

Node-RED **Shift report**의 `impact.candidateRuns`에는 측정 순간에 해당 설비에 배정된 검토 후보가 들어갑니다. `evidence`는 근거, `unknowns`는 미확인 항목, `checks`는 작업자가 확인할 사항입니다. 예를 들어 P-101의 최근 완료 정비는 WO-102이고 WO-104는 이미 접수됐습니다. 같은 작업을 다시 요청하기 전에 진행 상황을 확인하세요.

한 시점의 소견만으로 고장 지속 시간, LOT 불량, 라인 정지를 확정할 수 없습니다. 재고는 측정 당시 수량이며 `null`은 미확인, `0`은 가용 수량이 없다는 뜻입니다. 예제는 작업지시나 발주를 생성하지 않습니다.

## 공통 식별자와 단위

같은 이름의 설비도 사업장이 다르면 구분해야 합니다. **Shift report**의 `semantics.refs`에서 설비·장착 기록·측정 위치·이벤트 참조를 비교하세요. 베어링을 교체하면 `installation`이 바뀌고 `point`는 유지됩니다. `semantics.asOf`는 수신 시각과 관계없이 측정 시각입니다.

[한영 용어 사전과 검사 방법](knowledge/README.md#한국어)에서 키 범위와 단위 규칙을 확인하세요. 첫 명령은 예제 AAS까지 대조하고 두 번째는 파일의 공통 측정 규격만 검사합니다.

~~~sh
npm run knowledge:check
npm run knowledge:check -- contracts/measurement.example.json
~~~

## 장비 온톨로지

**같은 사양의 베어링도 서로 다른 부품입니다.** 첫 사업장에서 펌프 01의 BR-001과 모터 구동측의 BR-003은 BearingA 사양을 공유합니다. BR 번호는 실습을 위해 부여한 가상 식별자입니다.

~~~mermaid
flowchart LR
    P["측정 위치"] -->|관측| S["장착 위치 · 펌프 축"]
    S -->|소속| A["설비 · pump-01"]
    I["Fit01 · 교체 전"] --> S
    J["Fit02 · 교체 후"] --> S
    I --> B["부품 BR-001"] --> X["사양 BearingA"]
    J --> C["부품 BR-004"] --> Y["사양 BearingB"]
~~~

아래 첫 두 명령은 교체 직전과 교체 시각을 비교합니다. `position`과 `point`는 그대로이고 `installation`, `part`, `specification`이 바뀝니다. 세 번째는 모터 반구동측의 BR-005를 조회합니다.

~~~sh
npm run equipment:lookup -- factory-01 pump-01 pump-bearing-radial 2026-05-13T08:59:59.999Z
npm run equipment:lookup -- factory-01 pump-01 pump-bearing-radial 2026-05-13T09:00:00Z
npm run equipment:lookup -- factory-01 motor-01 motor-nde-radial 2026-05-12T08:00:00Z
~~~

[장비 온톨로지와 예제](knowledge/equipment/README.md#한국어)에서 RDF 원본과 검증 방식을 확인하세요. Node-RED의 `Shift report.payload.equipment`는 사양이나 장착 기록이 AAS와 충돌하면 `conflict`, 해당 시각에 기록이 없으면 `unmapped`를 반환합니다.

## 고장 온톨로지

**진동 소견은 어느 부품이나 설비를 확인해야 하는지 알려 줍니다.** [고장 유형 6종](knowledge/failure/README.md#한국어)을 [장비 온톨로지](knowledge/equipment/equipment.ttl)에 연결했습니다.

~~~mermaid
flowchart LR
    F["진동 분석 소견"] --> B["외륜 · 내륜 · 전동체 · 케이지"]
    F --> S["불평형 · 축 정렬 불량"]
    B -->|측정 시각| P["장착된 베어링"]
    S --> A["펌프 또는 모터"]
    P --> R["점검 후보"]
    A --> R
~~~

~~~sh
npm run failure:lookup
npm run failure:lookup -- outer-race
npm run impact:demo -- --details
~~~

**Shift report**에서 `failureModes`의 `findingIndex`로 원본 `findings`를 찾으세요. 첫 사업장의 펌프 01에 `outer-race` 소견이 있으면 교체 전에는 BR-001, 교체 시각부터는 BR-004가 점검 후보입니다. 같은 보고서의 불평형 소견은 설비를 가리킵니다. 신뢰도가 높아도 실제 고장 확인에는 별도 점검이 필요합니다.

현재 모의 파형은 외륜 충격을 재현합니다. 나머지 고장 유형은 모의 지표를 분석기에 입력해 코드와 대상의 연결을 검증했습니다.

## 진단 온톨로지

`npm run diagnosis:demo`로 펌프의 기준 신호와 충격 신호를 비교합니다. [진단 규칙 6개](knowledge/diagnosis/README.md#한국어)는 베어링과 회전축 소견을 구분합니다.

```mermaid
flowchart LR
    A["측정 이벤트"] --> B["포락선 고조파 분석"]
    B --> C["BPFO 90 Hz · 원본 소견"]
    C --> D["BR-001 외륜 이상 의심"]
    E["측정 당시 부품과 고장 유형"] --> D
```

`Shift report`의 `diagnosis.hypotheses[].supportedBy`로 근거를 찾고 `findingIndex`로 원문을 확인합니다. 기준 신호의 `no-finding`은 분석기가 소견을 내지 않았다는 뜻입니다. 고장 확정에는 별도 점검이 필요합니다.

## 정비 온톨로지

`npm run maintenance:demo`로 [모의 점검 이력](knowledge/maintenance/README.md#한국어)을 재생합니다. WO-104 완료 시각인 5월 13일 09시(UTC)에 교체 부품과 점검 기록이 보고서에 나타납니다.

```mermaid
flowchart LR
    H["BR-001 외륜 이상 의심"] --> R["탈거품 점검 · 외륜 손상 확인"]
    W["WO-104"] --> A["베어링 교체"]
    A --> R
    A --> P["BR-004 장착"]
```

`maintenanceTrace.reviews`가 참조하는 가설은 교체 전 BR-001에 관한 것입니다. 새 부품의 진단은 별도로 유지합니다.

## 생산·자재 온톨로지

`npm run production:demo`로 두 사업장의 [생산 구간과 교체용 자재 재고](knowledge/production/README.md#한국어)를 비교합니다. 5월 12일 08시(UTC) factory-01의 예제입니다.

```mermaid
flowchart LR
    M["pump-01 측정"] --> R["MES · RUN-01"]
    R --> O["생산 작업지시 PO-501"]
    R --> L["LOT-A"]
    M --> P["장착 부품 BR-001"]
    P --> S["AAS 베어링 사양 A"]
    S --> I["ERP 품목 BRG-A"]
    I --> W["MRO-01 · 보유 8개, 예약 5개, 가용 3개"]
```

`productionTrace`는 측정 당시의 생산 배정과 재고를 보여줍니다. 생산 구간이 겹치면 후보를 모두 남깁니다. LOT의 품질 영향이나 실제 자재 출고는 별도 기록으로 확인해야 합니다.

## AAS 의미 식별자와 장비 온톨로지

`npm run aas:check`로 두 사업장의 장착 이력 6건을 대조합니다. [매핑 규칙](knowledge/aas/README.md#한국어)은 현장마다 다른 속성 이름을 공통 개념에 연결합니다.

```mermaid
flowchart LR
    A["factory-01 · InstalledAt"] -->|semanticId| T["장착 시각 · eq:installedAt"]
    B["factory-02 · MountedOn"] -->|semanticId| T
    T --> C["측정 당시 장착 이력 선택"]
    C --> D["베어링 사양과 외륜 주파수 차수 조회"]
```

`Shift report`의 `aasMapping`에서 원본 이름과 의미 식별자를 확인하세요. 이전 예제의 AAS를 사용 중이라면 새 `aas.json`과 흐름을 함께 적용하세요. 필요한 의미 식별자가 없으면 조회가 중단됩니다.

## SHACL 데이터 검증

`npm run shacl:check`로 [필수 관계와 단위](knowledge/shacl/README.md#한국어)를 오프라인에서 검사합니다. `npm test`에도 이 검증이 포함됩니다.

```mermaid
flowchart LR
    T["장비 이력과 온톨로지"] --> V["SHACL 규칙 검사"]
    J["AAS·측정·ERP 예제"] --> P["검사할 값과 관계 추출"] --> V
    V -->|통과| OK["검증 결과 확인"]
    V -->|위반| E["대상·속성·규칙 확인 후 수정"]
```

기여할 장비 파일만 검사하려면 `npm run shacl:check -- --equipment knowledge/equipment/example.ttl`에서 파일 경로를 바꾸세요. [실패 예제](knowledge/shacl/invalid.example.ttl)는 부품 연결 누락과 장착·탈거 시각 역전을 보여줍니다.

## 지식 그래프에서 관계 조회

`npm run graph:query`로 5월 12일 07:30 UTC의 모의 펌프 측정값에서 출발해 [생산·재고·진단 근거](knowledge/graph/README.md#한국어)를 조회합니다. Node-RED로 예제 일곱 건을 재생하고 메모리에서 RDF 그래프를 구축합니다.

```mermaid
flowchart LR
    E["pump-01 측정"] --> R["RUN-01"] --> L["PO-501 · LOT-A"]
    E --> B["BR-001"] --> S["베어링 사양 A"]
    S --> P["같은 사양 · pump-02, motor-01 구동측"]
    E --> W["MRO-01 · BRG-A 가용 3개"]
    E --> H["외륜 이상 의심"]
    H -->|다음 날 09:00 UTC부터| V["WO-104 · 탈거품 손상 확인"]
```

`npm run graph:query -- demo-pump-01-0730 2026-05-13T09:00:00Z`로 점검 결과를 함께 봅니다. 생산 LOT와 재고는 측정 시점 기준으로 유지합니다. `npm run graph:query -- overlap`에서 두 LOT가 동시에 배정된 예제를 확인하세요.

## 현장 질문과 반례 회귀 테스트

`npm run graph:check`는 모의 신호 7건으로 그래프를 재구축하고 [현장 질문 10개](knowledge/questions/README.md#한국어)의 기본 사례와 반례를 비교합니다. 질문 문장은 검증할 판단을 설명하고, 이벤트와 조회 시각이 실제 조회 조건을 결정합니다.

| 현장 질문 | 기본 사례 | 반례 |
| --- | --- | --- |
| WO-104의 점검 결과를 볼 수 있나요? | 완료 시각에 확인 가능 | 1밀리초 전에는 미확인 |
| 생산 LOT 하나를 확정할 수 있나요? | 배정 공백으로 후보 없음 | 중복 배정으로 후보 두 개 |
| 창고에 있는 베어링을 쓸 수 있나요? | 보유 8개 중 3개 가용 | 보유 2개가 모두 예약돼 가용 0개 |

`npm run graph:check -- review-boundary --json`으로 완료 직전과 직후의 기대값과 조회값을 확인하세요. 코드 없이 [현장 질문과 반례를 제안](.github/ISSUE_TEMPLATE/field-question.md)할 수 있습니다.

## 진단 분석기 공통 입출력 v1.0

`npm run analyzer:demo`로 기준 신호와 충격 신호를 각각 두 분석기에 넣어 [공통 입출력 규격](contracts/analyzer/README.md#한국어)을 확인합니다.

```mermaid
flowchart LR
    A["측정 이벤트·위치·파형·분석 조건"] --> B["입력 검증"]
    B --> C["진동 규칙 분석기"]
    B --> D["RMS 계산기 · 데모"]
    C --> E["결과 검증 · 출처와 단위"]
    D --> E
    E --> F["분석기와 버전·지표·소견·경고"]
```

펌프 흐름은 진동 규칙 분석기의 결과를 `Shift report`의 `analyzerResult`에 담습니다. 데모의 RMS 계산기는 신호 크기만 계산합니다. `unavailable`은 분석 불가를 뜻하며 빈 소견으로 정상 판정을 내리지 않습니다.

## ML 이상 탐지와 진동 규칙 비교

`npm run anomaly:compare`는 모의 펌프 신호를 학습 40건, 임계값 설정 20건, 평가 40건으로 나눕니다. [비교 실험](blueprints/pump-handover/anomaly/README.md#한국어)은 정상 부하 변화를 정상으로, 단발 충격을 이상으로 분류합니다.

| 분석기와 학습 조건 | 이상 감지 | 정상 오탐 |
| --- | --- | --- |
| 진동 규칙 | 16 / 24 | 0 / 16 |
| 5-NN · 기준 신호 | 24 / 24 | 10 / 16 |
| 5-NN · 정상 부하 변화 포함 | 24 / 24 | 7 / 16 |

`npm run anomaly:compare -- --html comparison.html`로 오프라인 보고서를 만듭니다. 두 번째 ML 조건은 첫 결과를 본 뒤 같은 평가 자료로 비교한 탐색적 실험입니다. 현장 고장 진단 성능은 별도 검증이 필요합니다.

## 읽기 전용 근거 조회 API

`npm run evidence:serve`로 [로컬 API](api/evidence/README.md#한국어)를 시작한 뒤 [이벤트 목록](http://127.0.0.1:18082/v1/events)을 엽니다. 모의 이벤트 7건으로 만든 그래프를 조회합니다. 원시 파형은 응답에 포함하지 않습니다.

```mermaid
flowchart LR
    F["모의 인수인계 보고서"] --> G["RDF 그래프 · SHACL 검증"]
    G --> A["로컬 근거 조회 API"]
    A --> L["GET · 이벤트 목록"]
    A --> E["GET · 측정 당시 LOT·재고·진단 근거"]
    E --> R["reviewAsOf까지 완료한 점검"]
```

같은 이벤트의 [측정 당시 근거](http://127.0.0.1:18082/v1/events/factory-01/publisher/demo-pump-01-0730)와 [정비 완료 후 근거](http://127.0.0.1:18082/v1/events/factory-01/publisher/demo-pump-01-0730?reviewAsOf=2026-05-13T09:00:00Z)를 비교하세요. WO-104 확인 결과만 추가되고 측정 당시 LOT-A와 가용 재고 3개는 유지됩니다.

## MCP 에이전트 도구

`npm run mcp:demo`를 실행하면 [MCP 클라이언트](mcp/evidence/README.md#한국어)가 표준 입출력으로 서버를 시작하고 읽기 전용 도구 5개를 호출합니다. 별도 AI 계정이나 API 키 없이 모의 이벤트 7건으로 확인할 수 있습니다.

```mermaid
flowchart LR
    C["MCP 클라이언트"] -->|stdio| M["이벤트 목록 · 전체 근거 · 생산 · 재고 · 진단과 점검"]
    M -->|기본| S["16단계 조회 서비스"]
    M -->|api-port 지정| A["로컬 HTTP API"] --> S
    S --> G["검증된 모의 지식 그래프"]
```

`list_events`로 이벤트를 찾고 `get_diagnosis_reviews`로 점검 시각 전후를 비교하세요. `get_production_context`와 `get_spare_context`는 측정 당시 정보를 제공합니다. `get_event_evidence`는 전체 근거를 반환합니다.

## 제조 AI 에이전트

[제조 에이전트](agents/manufacturing/README.md#한국어)는 한영 예문과 질문의 유사도를 비교해 조회할 도구를 고릅니다. 외부 모델이나 API 키 없이 모의 데이터로 실행합니다.

```mermaid
flowchart LR
    Q["한영 질문"] --> A["질문 분류"] --> S["MCP 측정 목록"]
    S -->|여러 건| C["후보 제시"]
    S -->|한 건| T["진단·정비 / 생산 / 재고 조회"]
    T --> R["시각과 출처를 붙인 답변"]
```

```sh
npm run agent:demo
npm run agent:ask -- "펌프 1호의 진동 이상과 생산 LOT, 재고는?" --event demo-pump-01-0730
```

측정 당시에는 BR-001 외륜 이상이 의심됐고, 배정은 LOT-A, 가용 재고는 3개였습니다. 명령 끝에 `--review-as-of 2026-05-13T09:00:00Z`를 추가하면 다음 날 점검 WO-104에서 외륜 이상을 확인하고 BR-004로 교체한 기록도 표시합니다. `--json`으로 문장별 출처 ID와 도구 호출을 확인하세요.

## LLM 교대 인수인계 초안

[로컬 모델 실행 방법](agents/handover/README.md#한국어)을 따라 한 측정의 인수인계 초안을 생성하세요. `npm run handover:demo`는 모델 없이 서식을 보여줍니다.

```mermaid
flowchart LR
    A["제조 에이전트"] --> B["문장별 근거 ID"]
    B --> C["로컬 LLM 요약 항목 선택"]
    C --> D["참조 검증"]
    B --> E["원문과 각주 조립"]
    D --> E --> H["담당자 검토"]
```

측정 당시 BR-001 외륜 이상 의심과 다음 날 WO-104 점검 결과를 구분합니다. LLM이 핵심 근거와 검토 질문을 고르고, 원본 수치와 출처를 유지합니다.

## 인수인계 초안 평가

[평가 방법](agents/handover/EVALUATION.md#한국어)에 따라 같은 측정과 점검 기준 시각으로 규칙 기반 서식과 LLM 초안을 비교합니다. `npm run handover:evaluate`는 서식만 검사합니다. `-- --model 파일경로`를 추가하면 두 방식을 모두 평가합니다.

```mermaid
flowchart LR
    A["현장 질문과 반례"] --> B["동일 시점의 MCP 근거"]
    B --> C["규칙 기반 서식"]
    B --> D["LLM 초안"]
    C & D --> E["사실·출처·미확정 표시 검사"]
    C & D --> F["무작위 순서로 담당자 검토"]
    F --> G["검토 시간과 수정 필요 여부"]
```

자동 평가 결과에서 사람의 검토 시간은 미측정으로 남습니다. `npm run handover:review`로 별도 측정합니다.

## Python과 JavaScript에서 측정 근거 조회

`npm run evidence:serve`로 로컬 모의 API를 시작한 뒤 [SDK 설치 및 조회 예제](sdk/README.md#한국어)를 실행하세요. 두 언어에서 같은 이벤트를 골라 측정 당시 생산 LOT와 재고, 나중에 완료된 점검 결과를 비교할 수 있습니다.

```mermaid
flowchart LR
    P["Python 앱"] --> PY["Python SDK"]
    J["Node.js 앱"] --> JS["JavaScript SDK"]
    M["MCP 서버 · HTTP 모드"] --> JS
    PY --> API["읽기 전용 근거 API"]
    JS --> API
    API --> G["모의 지식 그래프"]
```

`npm run test:sdk`는 두 SDK가 같은 결과를 반환하는지 확인합니다. 별도로 서버를 시작할 필요가 없습니다.

## 외부 모듈 호환성 검증

`npm run module:check`로 두 공장의 현장 코드와 JavaScript 분석기 예제를 검사하세요. [기여자 검증 안내](modules/README.md#한국어)에서 별도 파일로 새 매핑과 Python·JavaScript 분석기를 시험하는 방법을 확인할 수 있습니다.

```mermaid
flowchart LR
    M["현장 매핑 JSON"] --> A["사업장·설비·AAS·측정점 대조"]
    P["Python 또는 JavaScript 분석기"] --> C["기준·충격 신호로 v1.0 규격 검사"]
    A --> R["항목별 통과·실패 결과"]
    C --> R
```

분석기는 사용자 권한으로 실행됩니다. 신뢰하는 파일만 지정하세요. 검증 과정에서 기본 설비 설정을 변경하거나 모듈을 배포하지 않습니다.

## Blueprint 카탈로그

저장소를 내려받아 `catalog/index.html`을 브라우저에서 여세요. 한영 검색과 분야 필터로 전체 Blueprint와 개별 실행 예제를 구분하고 각 항목의 실행 명령을 복사할 수 있습니다. [검색과 목록 등록 안내](catalog/README.md#한국어)

```sh
npm run catalog -- 펌프 MES
npm run catalog -- --kind blueprint
```

## MES·ERP REST 어댑터

`npm run systems:demo`로 임시 HTTP 서버에서 생산 LOT와 예약을 뺀 가용 재고를 조회하세요. 08시 UTC에는 LOT-A와 가용 3개가 표시됩니다. 09시 45분에는 두 생산 배정이 겹쳐 LOT가 확정되지 않고 가용 재고는 0개입니다.

```mermaid
flowchart LR
    E["측정 시각과 AAS 사양"] --> B["사업장별 설비·품목 매핑"]
    B --> M["MES 조회"] --> P["생산 LOT와 배정 후보"]
    B --> R["ERP 조회"] --> S["예약과 가용 재고"]
    P & S --> H["인수인계 근거와 생산 영향 검토"]
```

[현장 연동 안내](adapters/mes-erp/README.md#한국어)에서 읽기 전용 HTTPS 설정과 기존 보고서 갱신 방법을 확인하세요. 기본 Node-RED 흐름은 모의 데이터를 유지합니다. 실제 제조사 시스템은 미검증입니다.

## 개발 순서

**2단계 예제를 구현했습니다.** 09-B부터 09-D까지 [측정 데이터 규격 v1.0](contracts/README.md#한국어)을 적용했습니다. 10번에서 InfluxDB 저장과 조회를 추가했습니다. 10-A에서 모터 양쪽에 같은 분석기를 적용했습니다. 11번은 Grafana에서 측정 추세와 결측을 보여줍니다. 11-A에서 모의 MES 생산 작업과 LOT를 연결했습니다. 11-B에서 모의 ERP 가용 재고를 조회합니다. 11-C에서 CMMS 정비 작업지시와 완료 시각을 연결했습니다. 11-D에서 두 사업장의 코드와 시각을 변환합니다. 11-E에서 생산 영향 검토 후보와 근거를 표시합니다. 12번에서 식별자·시각·단위 규칙을 정의했습니다. 12-A에서 장비·부품·장착 기간을 연결했습니다. 12-B에서 고장 유형과 적용 대상을 연결했습니다. 12-C에서 관측·분석법·근거·가설을 연결했습니다. 12-D에서 정비 조치와 점검 결과를 연결했습니다. 12-E에서 생산 구간과 자재 재고를 연결했습니다. 13에서 AAS 의미 식별자를 장비 온톨로지에 연결했습니다. 13-A에서 SHACL로 필수 관계와 단위를 검증합니다. 14에서 지식 그래프 관계 조회를 추가했습니다. 14-A에서 현장 질문과 반례를 자동 검증합니다. 15에서 진단 분석기의 공통 입출력을 정의했습니다. 15-A에서 ML 이상 탐지와 진동 규칙을 비교합니다. 16에서 읽기 전용 근거 조회 API를 제공합니다. 16-A에서 MCP 조회 도구 5개를 제공합니다. 17에서 제조 에이전트가 여러 업무의 근거를 함께 조회합니다. 18에서 출처를 포함한 인수인계 초안을 만듭니다. 18-A에서 사실 오류·근거 누락과 검토 시간을 평가합니다. 19에서 Python·JavaScript 조회 SDK를 제공합니다. 20에서 현장 매핑과 외부 분석기의 호환성을 검사합니다. 21에서 Blueprint와 실행 예제를 검색할 수 있습니다. 22에서 MES·ERP REST 어댑터를 구현하고 로컬 모의 서버로 검증했습니다. 다음은 **23 산업별 사례 확장**입니다.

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

**진동이 커졌을 때 어떤 LOT를 생산했고, 교체할 부품은 사용할 수 있었을까요?** 먼저 생산관리(MES), 전사적 자원관리(ERP), 설비보전관리(CMMS)의 샘플 기록을 읽기 전용으로 연결합니다. 22번의 [REST 어댑터](adapters/mes-erp/README.md#한국어)는 별도 실행하며 실서버 검증은 남아 있습니다.

아래 그림은 초기 설계입니다. 현재 구현한 오프라인 그래프는 위의 [관계 조회](#지식-그래프에서-관계-조회)를 참고하세요.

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
