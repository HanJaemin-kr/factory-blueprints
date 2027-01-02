'use strict';

// Detect requests to act. Nouns such as "stock update" or "발주 이력" stay readable.
// This is an early, clear refusal. The actual boundary is the read-only tool list in index.js.
const ending = '(?:줘|주|라|놔|둬|세요|십시오|시오|자(?![가-힣])|(?=\\s|[.!,?]|$))';
const korean = [
    // 발주해줘, 취소하세요, 정지시켜
    '(?:발주|주문|삭제|변경|중지|정지|중단|취소|등록|생성|수정|예약|발행|실행|추가|승인|교체|가동)\\s*(?:을|를)?\\s*(?:좀\\s*)?(?:진행\\s*)?(?:해|하|시켜|시키)\\s*' + ending,
    // 주문 넣어줘, 꺼줄래
    '(?:넣어|걸어|내려|올려|끊어|만들어|바꿔|꺼|켜|멈춰|세워|지워|늘려|줄여|돌려)\\s*(?:줘|줄|주|라|놔|둬)',
    // 취소 부탁해, 발주 요청합니다
    '(?:발주|주문|삭제|변경|중지|정지|중단|취소|등록|생성|수정|예약|발행|실행|추가|승인|교체|가동)\\s*(?:좀\\s*)?(?:부탁|요청\\s*(?:해|합|드))',
    // A bare closing order: 작업지시 생성
    '(?:발주|삭제|변경|중지|정지|생성|발행|등록|취소)\\s*[.!]*\\s*$'
].map(source => new RegExp(source));

const verbs = 'delete|remove|write|update|cancel|create|issue|purchase|buy|stop|start|shut|reserve|order|close|approve|schedule|change|replace|modify|reset';
const nouns = 'status|history|number|numbers|list|id|ids|date|dates|records?|log|count|details|time|and|or|on|for|from|in|was|is|were|are';
const english = new RegExp(
    '(?:^|[.!?;,]\\s*|\\b(?:please|then|and|(?:can|could|would|will) you|go ahead and|(?:want|need|like)(?: you)? to)\\s+)' +
    '(?:please\\s+)?(?:' + verbs + ')\\b(?!\\s*(?:$|[?.!,])|\\s+(?:' + nouns + ')\\b)', 'i');

function isCommand(text) {
    const value = text.normalize('NFKC').trim();
    return english.test(value) || korean.some(pattern => pattern.test(value));
}

module.exports = isCommand;
