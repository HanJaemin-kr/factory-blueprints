# AAS semantic mapping · AAS 의미 매핑

[한국어](#한국어) · [Mapping](mapping.json) · [Equipment vocabulary](../equipment/equipment.ttl) · [AAS example](../../blueprints/pump-handover/aas.json) · [Resolver](../../blueprints/pump-handover/bearing.js)

Run `npm run aas:check` after `npm ci`. The local check compares the six installation intervals in the equipment example with the AAS fixture, including the replaced pump bearing and both motor positions. It checks installation IDs, times and specification references. The same resolver reads local JSON and BaSyx.

Each mapped element uses one `ExternalReference` with a single `GlobalReference` key. The key value is a project IRI beginning with `urn:factory-blueprints:equipment:`. These terms are specific to the example. The `idShort` of an installation such as `Fit01` still identifies a local record. Renaming it requires updating the matching equipment record.

| Local idShort / 현장 이름 | IRI suffix / 개념 | AAS element or value type / 형식 |
| --- | --- | --- |
| Installations, FittingHistory | InstallationHistory | Submodel |
| Fit01, Fit02, FitDE, FitNDE | Installation | SubmodelElementCollection |
| InstalledAt, MountedOn | installedAt | xs:dateTime |
| RemovedAt | removedAt | xs:dateTime |
| Position | positionCode | xs:string |
| Specification, BearingSpec | installedSpecification | ReferenceElement |
| BearingA, BearingB | Specification | Submodel |
| BpfoOrder | bpfoOrder | xs:double |

The specification element carries two references. Its `semanticId` describes its role. Its `value` is a `ModelReference` to a particular submodel. BPFO order is dimensionless (unit `1`). For example, 3.6 × 1,500 rpm ÷ 60 gives 90 Hz. The report preserves the source names and IRIs under `aasMapping`.

## Migrating the sample

Update the flow and AAS fixture together. If using the bundled BaSyx instance, restart it to reload the fixture. For custom data add the semantic references in the table to the corresponding fields. Keep the original model references. A missing or duplicate required term, an unexpected installation field or an incompatible datatype stops lookup. Extend the mapping and resolver before adding fields inside the installation collection.

## 한국어

저장소 루트에서 `npm ci` 후 `npm run aas:check`를 실행합니다. 모터 양쪽 위치와 펌프 교체 전후를 포함한 장착 이력 6건의 식별자, 시각, 사양 참조를 비교합니다. 로컬 JSON과 BaSyx 모두 같은 조회 로직을 사용합니다.

각 `semanticId`는 `ExternalReference`에 `GlobalReference` 키 하나를 담습니다. 키 값은 `urn:factory-blueprints:equipment:` 뒤에 표의 개념 이름을 붙인 프로젝트 전용 식별자입니다. 아래는 두 번째 사업장의 장착 시각입니다.

```json
{
  "modelType": "Property",
  "idShort": "MountedOn",
  "valueType": "xs:dateTime",
  "value": "2026-04-01T00:00:00Z",
  "semanticId": {
    "type": "ExternalReference",
    "keys": [
      { "type": "GlobalReference", "value": "urn:factory-blueprints:equipment:installedAt" }
    ]
  }
}
```

사양 참조의 `semanticId`는 속성의 역할을 나타내고 `value`의 `ModelReference`는 특정 베어링 사양을 가리킵니다. `Fit01` 같은 장착 기록 이름은 현장 식별자로 쓰이므로 변경 시 장비 이력도 갱신합니다. 외륜 주파수 차수는 무차원 값(단위 `1`)입니다. 1,500 rpm에서 차수 3.6은 90 Hz입니다.

기존 예제를 갱신할 때는 흐름과 `aas.json`을 함께 교체합니다. 예제 BaSyx를 사용한다면 재시작해 파일을 다시 읽습니다. 자체 데이터에는 기존 모델 참조를 유지하면서 표에 맞게 의미 식별자를 추가합니다. 필수 개념 누락·중복, 장착 기록 내부의 미등록 속성, 자료형 불일치가 있으면 조회를 중단합니다. 장착 기록에 속성을 추가하려면 매핑과 조회 로직을 함께 확장하세요.

## Contributor checks · 변경 후 검증

```sh
npm run aas:check
node blueprints/pump-handover/sync-flow.js
npm test
```
