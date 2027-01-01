# Blueprint catalog · Blueprint 카탈로그

[한국어](#한국어) · [Browser](index.html) · [Source entries](../blueprints/pump-handover/catalog.json) · [Tests](../test/catalog.test.js)

Open `catalog/index.html` in a browser from a local checkout. Keep the repository folders together. GitHub's file viewer shows the HTML source. No web server, account or package installation is needed to browse. Use Node.js 24+ and `npm ci` before running examples.

```sh
npm run catalog -- --kind blueprint --lang en
npm run catalog -- MES pump --category operations --lang en
node catalog --kind example --category integration --json
```

Press `/` to search. A query matches all words across both languages, tags, IDs, topics and script names. Click a suggested term or tag to start a fresh search. Type and topic filters narrow the results. The page URL remembers the search on reload. Clicking a command copies it without executing it. Open the guide for requirements. The handover template runs without an LLM. A full blueprint has its own folder and workflow. An example explores one part of that workflow.

## Add an entry

Create `blueprints/<folder>/catalog.json` as a JSON array. Include exactly one `blueprint` with the folder name as its ID. List related `example` entries in that array. IDs must be unique across folders. Adapt an existing entry to link a runnable script and a repository Markdown guide. The following is an example for the existing pump folder.

```json
[
  {
    "id": "pump-handover",
    "kind": "blueprint",
    "category": "equipment",
    "title": {"ko": "펌프 교대 인수인계", "en": "Pump shift handover"},
    "description": {"ko": "측정 당시 베어링과 정비 이력을 확인합니다.", "en": "Check the bearing and maintenance history at capture."},
    "tags": ["Node-RED", "진동", "vibration"],
    "script": "start",
    "doc": "blueprints/pump-handover/README.md"
  }
]
```

Categories are `equipment`, `operations`, `knowledge`, `ai` and `integration`. Use a script name from the root package.json. Run `npm run catalog:build` and `node --test test/catalog.test.js`. Include the manifest and generated `catalog/data.js` in the same change. Metadata checks verify script names and document paths. Run the example separately to verify behavior.

## 한국어

저장소를 내려받은 뒤 `catalog/index.html`을 브라우저에서 여세요. GitHub 파일 화면에서는 HTML 소스가 보입니다. 폴더 구조를 유지하면 서버나 설치 없이 목록을 볼 수 있습니다. 예제 실행 전에는 Node.js 24 이상에서 `npm ci`로 준비하세요.

```sh
npm run catalog -- 펌프 MES
npm run catalog -- --kind blueprint
node catalog 재고 --category operations --json
```

`/`를 누르면 검색창으로 이동합니다. 한영 제목과 설명, 태그, ID, 분야, 명령 이름에서 검색어가 모두 포함된 항목을 찾습니다. 추천 검색어나 태그를 누르면 새 검색을 시작합니다. 분야와 종류로 결과를 좁히고, 명령을 눌러 복사한 뒤 문서에서 준비 사항을 확인하세요. 새로고침해도 검색 조건이 유지됩니다.

새 Blueprint를 기여할 때는 `blueprints/<폴더명>/catalog.json`에 위 예시처럼 배열을 만드세요. 폴더명과 ID가 같은 `blueprint` 한 개와 관련 `example` 항목을 등록합니다. ID는 전체 저장소에서 고유해야 합니다. 분야는 설비·진단(`equipment`), 생산·정비(`operations`), 지식 모델(`knowledge`), 산업 AI(`ai`), 개발·연동(`integration`) 중 하나입니다.

`npm run catalog:build`로 목록을 갱신하고 `node --test test/catalog.test.js`로 확인하세요. 원본 목록과 생성된 `catalog/data.js`를 함께 제출합니다. 검사는 명령 등록 여부와 문서 경로를 확인합니다. 예제의 동작은 별도로 실행해서 확인하세요.
