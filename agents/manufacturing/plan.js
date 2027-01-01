'use strict';

const intents = require('./intents.json');
const timestamp = require('../../blueprints/pump-handover/timestamp');

// Compare short spans to labeled phrases so one question can select several tools.
const tokens = text => text.normalize('NFKC').toLowerCase().match(/[a-z0-9]+|[가-힣]+/g) ?? [];
function grams(text) {
    const result = new Set();
    for (const width of [2, 3]) {
        for (let i = 0; i <= text.length - width; i++) result.add(text.slice(i, i + width));
    }
    return result;
}
const examples = Object.entries(intents).flatMap(([domain, phrases]) => phrases.map(phrase => {
    const words = tokens(phrase);
    return { domain, phrase, words: words.length, text: words.join(''), features: grams(words.join('')) };
}));

function classify(text) {
    const words = tokens(text);
    const best = new Map();
    for (const ex of examples) {
        for (let i = 0; i + ex.words <= words.length; i++) {
            const span = words.slice(i, i + ex.words).join('');
            let score = 0;
            if (span === ex.text || (/[가-힣]/.test(ex.text) && span.includes(ex.text))) score = 1;
            else if (span.length >= 5 && ex.text.length >= 5 && (ex.words === 1 || span[0] === ex.text[0])) {
                const vector = grams(span);
                let common = 0;
                for (const f of vector) if (ex.features.has(f)) common++;
                score = common / Math.sqrt(vector.size * ex.features.size);
            }
            if (score >= 0.72 && score > (best.get(ex.domain)?.score ?? 0)) {
                best.set(ex.domain, { domain: ex.domain, phrase: ex.phrase, score });
            }
        }
    }
    return [...best.values()];
}

function plan(question, options = {}) {
    const ko = /[가-힣]/.test(question);
    const language = ko ? 'ko' : 'en';
    const reject = (status, korean, english) => ({ status, language, message: ko ? korean : english });
    if (typeof question !== 'string' || !question.trim() || question.length > 500) {
        return reject('unsupported', '질문은 1~500자로 입력하세요.', 'Supply a question of 1–500 characters.');
    }
    if (/발주|작업\s*지시\s*(?:생성|등록|발행)|꺼줘|켜줘|주문해|삭제|변경해|중지해|정지시켜|취소해|등록해|생성해|수정해|예약해|발행해|실행해|\b(delete|write|update|cancel|create|issue|purchase|stop|reserve|order\s+\d+)\b/i.test(question)) {
        return reject('read_only', '조회만 가능합니다. 작업지시·발주·설비 제어는 수행하지 않습니다.',
            'Read-only access. No work orders, purchases or control actions were performed.');
    }
    if (/\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}|\d+월\s*\d+일|오늘|어제|\b(today|yesterday)\b/i.test(question)) {
        return reject('invalid_time', '질문에서 날짜와 시각을 빼고 --at 또는 --review-as-of로 지정하세요.',
            'Move dates and times from the question to --at or --review-as-of.');
    }
    const matches = classify(question);
    if (!matches.length) return reject('unsupported', '진단·정비, 생산 LOT 또는 예비품 재고에 대해 질문하세요.',
        'Ask about diagnostics, maintenance, production lots or spares.');
    const selection = {};
    for (const [key, pattern] of [['siteId', /factory-\d+|(?:공장|사업장)\s*\d+/gi],
        ['assetId', /(?:pump|motor)-\d+|(?:펌프|모터)\s*\d+\s*호?/gi]]) {
        const ids = new Set((question.match(pattern) ?? []).map(raw => {
            const name = /pump|펌프/i.test(raw) ? 'pump' : /motor|모터/i.test(raw) ? 'motor' : 'factory';
            return name + '-' + raw.match(/\d+/)[0].padStart(2, '0');
        }));
        if (options[key] !== undefined) ids.add(options[key]);
        if (ids.size > 1) return reject('needs_selection', '한 사업장과 설비를 지정하세요.', 'Select one site and asset.');
        if (ids.size) selection[key] = [...ids][0];
    }
    const times = {};
    try {
        for (const key of ['capturedAt', 'reviewAsOf']) {
            if (options[key] !== undefined) times[key] = new Date(timestamp(options[key], key)).toISOString();
        }
    } catch {
        return reject('invalid_time', '시간대가 포함된 시각을 지정하세요.', 'Use timestamps with an explicit time zone.');
    }
    if (times.reviewAsOf && !matches.some(m => m.domain === 'diagnosis')) {
        return reject('invalid_time', '점검 조회 시각은 진단·정비 질문에만 적용됩니다.', 'Review cutoff applies to diagnosis and maintenance only.');
    }
    return { status: 'planned', language, matches, selection, ...times, eventId: options.eventId };
}

module.exports = { plan };
