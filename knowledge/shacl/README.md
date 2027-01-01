# SHACL validation · SHACL 데이터 검증

[한국어](#한국어) · [Equipment shapes](equipment.ttl) · [Blueprint shapes](blueprint.ttl) · [Validator](index.js) · [Tests](../../test/shacl.test.js)

Run `npm ci` from the repository root, then choose a command.

```sh
npm run shacl:check
npm run shacl:check -- --equipment knowledge/equipment/example.ttl
npm run --silent shacl:check -- --json
```

The first command validates the bundled examples locally. The second loads the equipment vocabulary and a single Turtle file with the equipment shapes. Replace the path with your file. The third prints a JSON summary for automation. Combine `--equipment` with `--json` for a file-specific report.

| Source / 입력 | Checks / 검증 |
| --- | --- |
| Equipment / 장비 | Asset → site, point → position → asset, installation → position and component → specification. Required counts, classes, IRI references, zoned timestamps and removal after installation. |
| Failure and diagnosis / 고장·진단 | Finding codes, applicable classes, rule methods, indicators and failure mode references. |
| Maintenance / 정비 | Action type and outcome codes. |
| AAS / 자산관리셸 | Positive double BPFO order on each bearing specification, dimensionless unit `1` from the mapping. |
| Measurement / 측정 | Sample event references an existing point and installation. Acceleration unit `g`. |
| ERP / 재고 | Item → specification, balance → item, item and stock unit `EA` across both sites. |
| Shared quantities / 공통 단위 | Ten declared units in [core.json](../core.json), including `rpm`, `Hz`, `sample` and `1`. |

The validator builds an in-memory RDF dataset from the Turtle sources and selected JSON fields. The `urn:factory-blueprints:check:` predicates belong to this validation view. The equipment profile also requires at least one installation to prevent empty inputs from passing. The sets of checks above cover this sample. Keep `npm run aas:check` and `npm test` for source mappings, installation overlaps, cross-site identity and business rules. The existing test workflow runs the bundled validation through `npm test`. SHACL runs offline and does not modify the input or block live messages.

## Reproduce two violations · 오류 두 건 재현

```sh
npm run shacl:check -- --equipment knowledge/shacl/invalid.example.ttl
```

The [intentional failure](invalid.example.ttl) identifies `urn:demo:fit` twice. Link `eq:component` to a typed component with its specification and put `eq:removedAt` after `eq:installedAt`. Compare with the [valid equipment graph](../equipment/example.ttl). Exit codes are `0` for success, `1` for violations and `2` for input or execution errors.

## 한국어

저장소 루트에서 `npm ci` 후 위 명령을 실행합니다.

- `npm run shacl:check`는 장비 이력과 온톨로지, AAS 사양, 측정 예제, 두 사업장 ERP 자료에서 검사할 값을 추출해 메모리에서 검증합니다.
- `--equipment`는 지정한 Turtle 파일에 장비 규칙만 적용합니다. 사업장·설비·위치·측정점·부품·사양을 함께 정의하고 장착 이력을 한 건 이상 포함하세요. 빈 파일 통과를 막기 위한 최소 이력 검사는 실행기가 담당합니다.
- `--json`은 `focus`에 위반 대상, `path`에 속성, `constraint`에 규칙, `message`에 설명을 반환합니다. 경로 앞의 `^`는 관계를 역방향으로 따라간다는 뜻입니다.

[실패 예제](invalid.example.ttl)의 `urn:demo:fit`은 부품 관계가 빠졌고 탈거 시각이 장착 시각보다 이릅니다. 사양을 가진 부품을 `eq:component`로 연결하고 `eq:removedAt`을 장착 이후로 수정하세요. 종료 코드는 통과 `0`, 규칙 위반 `1`, 입력 또는 실행 오류 `2`입니다.

장착 기간 중복, 사업장별 식별자, 원본 AAS 매핑과 업무 규칙은 기존 `npm run aas:check`와 `npm test`에서 함께 확인합니다. SHACL 검사는 개발·기여 단계에서 실행하며 원본 데이터와 실시간 메시지 흐름을 변경하지 않습니다.
