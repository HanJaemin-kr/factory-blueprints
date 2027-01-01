'use strict';

const { ask } = require('../manufacturing');

async function draft(client, tools, options, generate) {
    const ko = options.language !== 'en';
    const result = await ask(client, tools, ko ? '진단과 정비 결과, 생산 LOT와 재고' :
        'Diagnosis, maintenance, production lot and stock', options);
    if (!['answered', 'partial'].includes(result.status)) return result;
    return compose(result, generate);
}

async function compose(result, generate) {
    const { summary, reviewAsOf, trace } = result;
    const facts = result.facts.map((fact, i) => ({ ...fact, id: 'F' + (i + 1) }));
    if (!facts.length || facts.some(f => !f.text || !f.sources.includes(summary.event) ||
        f.sources.some(id => typeof id !== 'string' || !id.trim()))) throw new Error('Missing source');
    const questions = result.language === 'ko' ? {
        inspection: '진단 가설과 점검 결과를 구분해 확인했나요?',
        production: '해당 시각의 생산 배정을 MES 기록과 대조했나요?',
        stock: '예약 수량을 반영한 가용 재고를 확인했나요?'
    } : {
        inspection: 'Have hypotheses and inspection outcomes been reviewed separately?',
        production: 'Has the assignment at capture been checked against MES records?',
        stock: 'Has available stock been checked against reservations?'
    };
    const input = facts.map(({ id, domain, text, unresolved }) => ({ id, domain, text, unresolved }));
    const lead = facts.filter(f => f.kind === 'diagnosis' || f.unresolved).map(f => f.id);
    const context = facts.filter(f => ['inspection', 'production', 'spares'].includes(f.kind) &&
        !lead.includes(f.id)).map(f => f.id);
    if (!context.length) context.push(facts.find(f => f.kind === 'installation').id);
    const plan = generate ? await generate(input, { ...questions }, { lead: [...lead], context: [...context] }) : {
        lead: lead[0],
        context: context[0], question: 'inspection'
    };
    if (!plan || Object.keys(plan).length !== 3 || !lead.includes(plan.lead) || !context.includes(plan.context) ||
        typeof plan.question !== 'string' || !Object.hasOwn(questions, plan.question)) {
        throw new Error('Invalid handover references');
    }
    const highlights = [plan.lead, plan.context];
    return { status: 'draft', reviewRequired: true, mode: generate ? 'llm' : 'template',
        language: result.language, summary, reviewAsOf, trace, facts, highlights,
        open: facts.filter(f => f.unresolved).map(f => f.id), question: questions[plan.question] };
}

function markdown(report) {
    const ko = report.language === 'ko';
    const t = (a, b) => ko ? a : b;
    const { summary: s, facts, highlights, open } = report;
    const lines = [
        '# ' + t('교대 인수인계 초안 · 담당자 검토 필요', 'Shift handover draft · Review required'),
        '', [s.simulated ? t('모의 데이터', 'Simulated') : t('측정 데이터', 'Measurement'),
            report.mode === 'llm' ? 'LLM' : t('서식 예시', 'Template'), s.siteId, s.assetId, s.measurementPointId].join(' · '),
        '', '- ' + t('측정 시각 ', 'Captured ') + s.capturedAt + ' · ' + s.eventId,
        '- ' + t('점검 조회 기준 ', 'Inspection cutoff ') + report.reviewAsOf,
        '', '## ' + t('핵심 요약', 'Highlights'), ''
    ];
    const line = f => '- ' + f.text + ' [^' + f.id + ']';
    for (const id of highlights) lines.push(line(facts.find(f => f.id === id)));
    lines.push('', '## ' + t('추가 근거', 'Supporting records'), '');
    for (const f of facts) if (!highlights.includes(f.id)) lines.push(line(f));
    lines.push('', '## ' + t('담당자 확인', 'Human review'), '');
    for (const id of open) {
        const fact = facts.find(f => f.id === id);
        lines.push('- ' + t('미확정 · ', 'Unresolved · ') + fact.text + ' [^' + id + ']');
    }
    lines.push('- ' + report.question, '- ' + t('생산 배정만으로 품질 영향이나 가동 중단을 판단할 수 없습니다.',
        'Assignment alone does not establish quality impact or downtime.'), '',
        '## ' + t('출처', 'Sources'), '', s.event, '');
    for (const f of facts) lines.push('[^' + f.id + ']: ' + f.sources.join(' · '), '');
    return lines.join('\n');
}

module.exports = { draft, compose, markdown };
