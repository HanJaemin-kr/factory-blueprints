'use strict';

const { withClient } = require('../../mcp/evidence/client');
const { plan } = require('./plan');
const describe = require('./answer');

const toolFor = {
    diagnosis: 'get_diagnosis_reviews', production: 'get_production_context', spares: 'get_spare_context'
};

async function ask(client, tools, question, options = {}) {
    const request = plan(question, options);
    const trace = [];
    const base = { question, language: request.language, trace };
    if (request.status !== 'planned') return { ...base, ...request };
    const domains = request.matches.map(m => m.domain);
    base.matches = request.matches;
    const ko = request.language === 'ko';
    async function read(name, args) {
        if (!tools.some(t => t.name === name && t.annotations?.readOnlyHint === true)) throw new Error('Tool unavailable');
        const step = { name, args, ok: false };
        trace.push(step);
        const result = await client.callTool({ name, arguments: args });
        if (result.isError || !result.structuredContent) throw new Error('Evidence unavailable');
        step.ok = true;
        return result.structuredContent;
    }

    try {
        const { events } = await read('list_events', request.selection);
        const candidates = events.filter(row =>
            Object.entries(request.selection).every(([key, value]) => row[key] === value) &&
            (request.eventId === undefined || row.eventId === request.eventId) &&
            (!request.capturedAt || row.capturedAt === request.capturedAt));
        if (!candidates.length) return { ...base, status: 'not_found',
            message: ko ? '조건에 맞는 측정이 없습니다.' : 'No matching observation.' };
        if (candidates.length !== 1) return { ...base, status: 'needs_selection', candidates,
            message: ko ? '측정이 여러 건입니다. --event로 한 건을 선택하세요.' : 'Select a single observation with --event.' };
        const [summary] = candidates;
        const { siteId, idOrigin, eventId } = summary;
        if (request.reviewAsOf && request.reviewAsOf < summary.capturedAt) {
            return { ...base, status: 'invalid_time', message: ko ? '점검 조회 시각이 측정보다 이릅니다.' : 'Review time precedes capture.' };
        }
        const cutoff = request.reviewAsOf ?? summary.capturedAt;
        const calls = domains.length === 3 ? ['get_event_evidence'] : domains.map(domain => toolFor[domain]);
        const evidence = {};
        for (const name of calls) {
            const args = { siteId, idOrigin, eventId };
            const diagnostic = name === 'get_event_evidence' || name === toolFor.diagnosis;
            if (diagnostic && request.reviewAsOf) args.reviewAsOf = cutoff;
            const data = await read(name, args);
            if (['event', 'siteId', 'idOrigin', 'eventId', 'assetId', 'measurementPointId'].some(key => data.summary[key] !== summary[key]) ||
                 data.capturedAt !== summary.capturedAt ||
                (evidence.part && evidence.part !== data.part) || (diagnostic && data.reviewAsOf !== cutoff)) {
                throw new Error('Inconsistent evidence');
            }
            if (diagnostic && data.hypotheses.some(h => h.reviews.some(r =>
                !(Date.parse(r.completedAt) <= Date.parse(cutoff))))) throw new Error('Invalid review time');
            Object.assign(evidence, data);
        }
        const facts = describe(evidence, domains, request.language);
        return { ...base, status: facts.some(f => f.unresolved) ? 'partial' : 'answered',
            summary, reviewAsOf: evidence.reviewAsOf, facts, evidence };
    } catch {
        return { ...base, status: 'unavailable', message: ko ? '조회 근거를 검증할 수 없습니다.' : 'Unable to verify evidence.' };
    }
}

function render(result) {
    const lines = [result.question];
    if (result.message) lines.push(result.message);
    for (const c of result.candidates ?? []) lines.push([c.eventId, c.siteId, c.assetId, c.capturedAt].join(' · '));
    if (result.summary) {
        const s = result.summary;
        const ko = result.language === 'ko';
        lines.push([s.simulated ? (ko ? '모의 측정' : 'Simulated') : 'Measurement', s.siteId, s.assetId,
            s.measurementPointId, s.capturedAt, s.eventId].join(' · '));
        if (result.reviewAsOf) lines.push((ko ? '점검 조회 기준 ' : 'Review cutoff ') + result.reviewAsOf);
        for (const f of result.facts) lines.push('- ' + f.text);
        if (result.evidence.production) lines.push(ko ? '생산 배정만으로 품질 영향이나 가동 중단을 판단할 수 없습니다.' :
            'Assignment alone does not establish quality impact or downtime.');
    }
    if (result.trace.length) lines.push('MCP · ' + result.trace.map(t => t.name + (t.ok ? '' : ' ×')).join(' → '));
    return lines.join('\n');
}

async function main(args) {
    const flags = { '--event': 'eventId', '--asset': 'assetId', '--site': 'siteId', '--at': 'capturedAt',
        '--review-as-of': 'reviewAsOf', '--api-port': 'port' };
    const options = {};
    const words = [];
    let json = false, demo = false;
    while (args.length) {
        const arg = args.shift();
        if (arg === '--json') json = true;
        else if (arg === '--demo') demo = true;
        else if (Object.hasOwn(flags, arg)) {
            if (!args[0] || args[0].startsWith('--') || Object.hasOwn(options, flags[arg])) throw new Error('Invalid ' + arg);
            options[flags[arg]] = args.shift();
        } else if (arg.startsWith('--')) throw new Error('Unknown option ' + arg);
        else words.push(arg);
    }
    if (!demo && !words.length) throw new Error('Expected a question. Try npm run agent:demo');
    const examples = [
        ['펌프 1호의 진동 이상과 생산 LOT, 예비품 재고 및 정비 결과를 알려줘', { eventId: 'demo-pump-01-0730', reviewAsOf: '2026-05-13T09:00:00Z' }],
        ['생산 LOT가 어느 건가요?', { eventId: 'overlap' }],
        ['Which spares were available?', { eventId: 'motor-nde' }]
    ];
    await withClient(options.port ? ['--api-port', options.port] : [], async (client, tools) => {
        const results = [];
        for (const [question, input] of demo ? examples : [[words.join(' '), options]]) {
            const result = await ask(client, tools, question, input);
            results.push(result);
            if (!json) console.log(render(result) + '\n');
            if (result.status === 'unavailable') process.exitCode = 1;
        }
        if (json) console.log(JSON.stringify(demo ? results : results[0], null, 2));
    });
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 2;
});

module.exports = { ask, render };
