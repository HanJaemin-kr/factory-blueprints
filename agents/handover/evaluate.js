'use strict';

const { parseArgs } = require('node:util');
const { basename } = require('node:path');
const { withClient } = require('../../mcp/evidence/client');
const { ask } = require('../manufacturing');
const { compose } = require('./draft');
const audit = require('./audit');
const generate = require('./model');
const { validateCases, checkAnswer } = require('../../knowledge/questions');
const cases = require('../../knowledge/questions/cases.json');

function scenarios() {
    validateCases(cases);
    const groups = new Map();
    for (const pair of cases) {
        for (const side of ['example', 'counterexample']) {
            const { event, reviewAsOf } = pair[side];
            const key = JSON.stringify([event, reviewAsOf]);
            if (!groups.has(key)) groups.set(key, { eventId: event, reviewAsOf, checks: [] });
            groups.get(key).checks.push({ pair, side });
        }
    }
    return [...groups.values()];
}

async function evidence(client, tools, options, language) {
    const source = await ask(client, tools, language === 'en' ? 'Diagnosis, maintenance, production lot and stock' :
        '진단과 정비 결과, 생산 LOT와 재고', options);
    if (!['partial', 'answered'].includes(source.status)) throw new Error(source.message);
    return source;
}

async function evaluate(client, tools, model, language = 'ko') {
    const rows = [];
    const totals = {};
    let checks = 0, sourceErrors = 0;
    for (const scenario of scenarios()) {
        const source = await evidence(client, tools, scenario, language);
        const results = scenario.checks.map(({ pair, side }) => checkAnswer(pair, side, source.evidence));
        checks += results.length;
        sourceErrors += results.reduce((sum, result) => sum + result.differences.length, 0);
        const row = { eventId: scenario.eventId, capturedAt: source.summary.capturedAt,
            reviewAsOf: source.reviewAsOf, checks: results, reports: {} };
        for (const mode of model ? ['template', 'llm'] : ['template']) {
            const start = performance.now();
            const report = await compose(source, mode === 'llm' ? model : undefined);
            const generationMs = performance.now() - start;
            const result = audit(source, report);
            row.reports[mode] = { ...result, generationMs, reviewMs: null };
            const total = totals[mode] ??= { reports: 0, expectedFacts: 0, errors: 0, missing: 0,
                generationMs: 0, reviewMs: null };
            total.reports++;
            total.expectedFacts += result.expectedFacts;
            total.errors += result.errors.length;
            total.missing += result.missing.length;
            total.generationMs += generationMs;
        }
        rows.push(row);
    }
    const comparison = model ? {
        distinctLlmQuestions: new Set(rows.map(row => row.reports.llm.question)).size,
        identicalHighlights: rows.filter(({ reports: r }) =>
            r.template.highlights.join() === r.llm.highlights.join()).length,
        identicalQuestions: rows.filter(({ reports: r }) => r.template.question === r.llm.question).length
    } : null;
    const passed = !sourceErrors && Object.values(totals).every(t => !t.errors && !t.missing);
    return { passed, language, scenarios: rows.length, checks, sourceErrors, totals, comparison, rows };
}

async function main() {
    const { values } = parseArgs({ options: { model: { type: 'string' }, json: { type: 'boolean' },
        lang: { type: 'string', default: 'ko' } } });
    if (!['ko', 'en'].includes(values.lang)) throw new Error('Expected --lang ko|en');
    const model = values.model ? generate.bind(null, values.model) : undefined;
    const result = await withClient([], (client, tools) => evaluate(client, tools, model, values.lang));
    result.model = model ? basename(values.model) : null;
    if (values.json) console.log(JSON.stringify(result, null, 2));
    else {
        console.log('Scenarios', result.scenarios, '· Reference checks', result.checks, '· Source errors', result.sourceErrors);
        console.table(result.totals);
        if (result.comparison) console.log(result.comparison);
        if (!model) console.log('Template only. Supply --model FILE.gguf for paired evaluation.');
        console.log('Human review time is unmeasured. Use npm run handover:review.');
        if (!result.passed) console.log('Use --json for individual differences.');
    }
    if (!result.passed) process.exitCode = 1;
}

if (require.main === module) main().catch(error => {
    console.error(error.message);
    process.exitCode = 2;
});

module.exports = { scenarios, evidence, evaluate };
