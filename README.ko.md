# Factory Blueprints

[English](README.md) · [기여 방법](CONTRIBUTING.md)

제조 현장에 맞게 고쳐 쓸 수 있는 Node-RED 플로우를 공유합니다. 각 예제에 샘플 데이터, 예상 결과, 설계 이유와 현장에 맞게 바꿔야 할 설정을 담습니다.

## 펌프 진동과 정비 이력으로 인수인계하기

같은 펌프에서 얻은 두 가지 모의 신호를 비교합니다. 하나에는 베어링 외륜 결함을 가정한 충격이 반복됩니다. 두 결과에 측정 시점까지 완료된 가장 최근 정비 기록을 붙입니다.

Node.js 24와 npm을 준비한 후 아래 명령을 실행하세요.

```sh
git clone https://github.com/HanJaemin-kr/factory-blueprints.git
cd factory-blueprints
npm ci --ignore-scripts
npm start
```

1. [Node-RED](http://127.0.0.1:1888)에서 오른쪽 **Debug** 탭을 엽니다.
2. **Baseline** 왼쪽 버튼을 누른 다음 **Bearing impacts** 버튼을 누릅니다.
3. 두 **Shift report**의 `findings`와 `lastService`를 펼쳐 봅니다.

기준 신호의 소견 목록은 비어 있고, 충격 신호에는 `outer-race`가 나타납니다. 예상 외륜 결함 주파수는 90Hz입니다. 두 경우 모두 최근 정비 기록은 커플링 점검 `WO-102`입니다. 베어링 교체는 측정 다음 날이라 제외됩니다.

모든 데이터는 가상입니다. 진단 결과는 점검을 돕는 참고 자료입니다. 로컬 개발 환경에서 실행하고 Ctrl+C로 종료하세요. 편집기 변경은 `.runtime/flows.json`에 저장됩니다.

[플로우 파일](blueprints/pump-handover/flows.json) · [센서 연결과 설계 근거](blueprints/pump-handover/README.md)
