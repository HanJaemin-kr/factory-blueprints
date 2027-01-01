# Module compatibility · 외부 모듈 호환성 검증

[한국어](#한국어) · [Mapping schema](mapping.schema.json) · [Analyzer v1.0](../contracts/analyzer/README.md) · [Tests](test.js)

From the repository root use Node.js 24+ and `npm ci`. Python examples and the full test suite also need Python 3.8+. Set `PYTHON` to the interpreter path if necessary.

```sh
npm run module:check
npm run module:check -- --mapping modules/examples/aliases.json
npm run module:check -- --analyzer modules/examples/peak.py
node modules --analyzer modules/examples/peak.js --mapping modules/examples/aliases.json --json
npm run test:modules
```

**Run only trusted code.** The analyzer runs as your user with access to your files, environment and network. The checker does not sandbox it. Mapping validation reads JSON only. With no file arguments the command checks the bundled mapping and JS example. With one option it checks only the selected file. Two options run independent checks. Exit 0 means all selected checks passed, 1 means at least one failed and 2 indicates a CLI error. Use `node modules` directly for clean JSON.

### Site codes

Copy [aliases.json](examples/aliases.json) outside the repository. Supply local codes for existing canonical assets. Each row names a site, local code, asset, AAS shell and an existing measurement point. A point is checked against the asset. The alias itself resolves to the asset, so use the measurement point separately if the asset has multiple sensors. Reusing a code at different sites is allowed. A collision within one site, a new shell or an unknown point fails. No configuration is written. Use `applyMapping` in your integration to obtain a validated copy of the site profiles.

```js
const { applyMapping } = require('./modules');
const { mapInput } = require('./blueprints/pump-handover/sites');
const sites = applyMapping(require('./modules/examples/aliases.json')).map(p => p.site);
const { site, assetId, aasId } = mapInput(sites, 'factory-02', 'LOCAL-P7');
console.log(site.siteId, assetId, aasId);
```

### Analyzer entry files

Copy [peak.py](examples/peak.py) or [peak.js](examples/peak.js). Accept one UTF-8 [input](../contracts/analyzer/input.schema.json) through stdin, write exactly one [output](../contracts/analyzer/output.schema.json) to stdout and exit. Send diagnostics to stderr. Each synthetic scenario starts a fresh process in the file's directory. Accepted extensions are .py, .js, .cjs and .mjs. Each call has a 10-second timeout and 1 MiB per output stream.

The checker reuses `runAnalyzer` for baseline and bearing impacts. Preserve event, point, analyzer ID and version. Use consistent units. A successful result needs a metric or finding. For unavailable data supply a warning with no metrics or findings. At least one sample must succeed. For an existing JavaScript function use `checkAnalyzer(fn)` directly. Passing these checks verifies the sample interface only. It does not measure diagnostic accuracy, register the module or deploy it to Node-RED.

## 한국어

저장소 루트에서 Node.js 24 이상으로 `npm ci`를 실행하세요. Python 예제와 전체 모듈 테스트는 Python 3.8 이상도 필요합니다. 위 명령에서 파일 경로를 기여자의 로컬 파일로 바꿀 수 있습니다. `--mapping`은 JSON만 읽습니다. **분석기는 현재 사용자 권한으로 실행되므로 신뢰하는 코드만 지정하세요.** 파일·환경 변수·네트워크 접근을 격리하지 않습니다.

- 현장 담당자는 [매핑 예제](examples/aliases.json)를 복사한 뒤 사업장, 현장 코드, 기존 설비 ID, AAS ID, 측정점을 입력하세요. 두 공장이 같은 현장 코드를 써도 됩니다. 같은 공장의 기존 코드와 충돌하거나 AAS·측정점이 일치하지 않으면 해당 행을 표시합니다. 측정점은 소속만 확인하며 별칭은 설비 단위입니다. `applyMapping`은 복사본을 반환하고 기본 설정은 유지합니다.
- 분석기 개발자는 [Python](examples/peak.py) 또는 [JavaScript](examples/peak.js) 예제로 시작하세요. 표준 입력에서 UTF-8 JSON 한 건을 읽고 표준 출력에 결과 JSON 한 건만 작성합니다. 로그는 표준 오류로 보냅니다. 모의 기준 신호와 베어링 충격 신호마다 새 프로세스를 실행합니다. 실행 제한은 건당 10초, 출력 제한은 스트림당 1 MiB입니다.
- 이벤트·측정점·분석기 ID·버전·단위를 검사합니다. 성공 응답에는 지표나 소견이 필요합니다. 분석 불가 응답은 경고와 빈 지표·소견을 반환합니다. 두 신호 중 하나 이상에서 분석에 성공해야 합니다. 기존 JavaScript 함수는 `checkAnalyzer(fn)`으로 검사할 수 있습니다.
- 파일 옵션을 생략하면 포함된 매핑과 JS 예제를 검사합니다. 두 파일을 지정하면 각각 독립적으로 판정합니다. 종료 코드 0은 통과, 1은 호환성 검사 실패, 2는 명령 입력 오류입니다. `--json` 결과와 모의 입력·실패 사례를 함께 공유하세요. 통과 범위는 예제 인터페이스입니다. 진단 정확도나 실제 현장 적합성은 별도 검증해야 하며 자동 등록·배포되지 않습니다.
