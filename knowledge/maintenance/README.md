# Maintenance ontology · 정비 온톨로지

[한국어](#한국어) · [Turtle](maintenance.ttl) · [Compiler and report](index.js) · [Sample CMMS](../../blueprints/pump-handover/cmms.json) · [Diagnosis](../diagnosis/README.md)

Run `npm run maintenance:demo` after `npm ci`. The local Node-RED test runtime passes three simulated frames to the sensor validation node. No broker or external database is required. The inspection is fictional.

| UTC | WO-104 | Fitted / 장착 부품 | Report / 보고서 |
| --- | --- | --- | --- |
| 2026-05-12 07:30 | Not opened / 접수 전 | BR-001 | Outer race suspected / 외륜 이상 의심 |
| 2026-05-13 08:30 | In progress / 진행 중 | BR-001 | No result yet / 점검 결과 미공개 |
| 2026-05-13 09:00 | Completed / 완료 | BR-004 | Damage confirmed on BR-001 / 탈거한 BR-001 손상 확인 |

Follow `maintenanceTrace.actions[].fulfills` to a site-scoped order and `records` to a review. The review's `reviews` field identifies the **earlier** `diagnosis.hypotheses[].id` by publisher event and finding index. The replay checks ID, failure mode and target against the original analysis. The offline flow carries these references without querying a historical event store.

The sample records the inspection at completion. Work order completion alone supplies no verdict. An explicit review may be `confirmed`, `refuted` or `inconclusive`. The earlier report remains unchanged. Open and cancelled orders produce no completed actions.

## 한국어

저장소 루트에서 `npm ci` 후 `npm run maintenance:demo`를 실행합니다. 외부 브로커나 데이터베이스 없이 Node-RED 센서 검증 단계에 모의 신호 세 건을 입력합니다. 점검 기록도 예제용입니다.

1. `maintenanceTrace.orders`에서 사업장별 작업지시와 요청한 조치 유형을 확인합니다. 접수·진행·취소 상태에는 완료 조치가 생기지 않습니다.
2. `actions[].fulfills`로 작업지시를 찾습니다. 교체 시 `removedPart`와 `installedPart`를 장비 온톨로지의 장착 기간과 대조합니다.
3. `actions[].records`와 같은 `id`의 점검 기록을 찾습니다. `reviews`는 과거 진단 가설 ID입니다. 데모는 발행 이벤트와 소견 순번으로 가설을 찾아 고장 유형과 대상까지 비교합니다. 일반 흐름은 과거 보고서를 별도로 조회하지 않고 참조 ID를 전달합니다.

이 예제에서는 완료 시각에 점검 결과를 기록합니다. 작업 완료나 부품 교체만으로는 고장을 확정하지 않습니다. 점검 기록은 확인(`confirmed`), 반증(`refuted`), 판단 보류(`inconclusive`)를 구분하며 이전 진단을 그대로 보존합니다.

## Extending the example · 예제 확장

Use explicit `actionCode` values from [maintenance.ttl](maintenance.ttl). Supply independent `replacement` and `review` records as needed. The sample accepts one review per hypothesis. Rebuild with `node blueprints/pump-handover/sync-flow.js` and run `npm test`.

작업명과 별도로 `actionCode`를 지정하고 필요에 따라 교체 이력과 점검 기록을 추가합니다. 현재 예제는 가설당 점검 기록 한 건을 지원합니다. 변경 후 위 명령으로 흐름을 다시 생성하고 테스트합니다.
