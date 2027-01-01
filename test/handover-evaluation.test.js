'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { withClient } = require('../mcp/evidence/client');
const { evaluate, evidence, scenarios } = require('../agents/handover/evaluate');
const { compose, markdown } = require('../agents/handover/draft');
const audit = require('../agents/handover/audit');
const review = require('../agents/handover/review');

const model = (_, questions, choices) => ({ lead: choices.lead[0], context: choices.context[0], question: 'stock' });

test('pair both modes on identical inputs, keeping review time unmeasured', { timeout: 30000 }, () =>
    withClient([], async (client, tools) => {
        const result = await evaluate(client, tools, model, 'en');
        assert.equal(result.passed, true);
        assert.equal(result.scenarios, scenarios().length);
        assert.equal(result.checks, 2 * require('../knowledge/questions/cases.json').length);
        assert.equal(result.comparison.identicalQuestions, 0);
        for (const row of result.rows) {
            const { template, llm } = row.reports;
            assert.equal(template.expectedFacts, llm.expectedFacts);
            assert.equal(llm.reviewMs, null);
            assert.equal(template.reviewMs, null);
            assert.ok(llm.generationMs >= 0);
        }
        const baseline = await evaluate(client, tools);
        assert.equal(baseline.comparison, null);
        assert.equal(baseline.totals.llm, undefined);
    }));

test('audit catches altered statements, shared upstream errors, missing references and removed warnings',
    { timeout: 30000 }, () => withClient([], async (client, tools) => {
        const source = await evidence(client, tools, { eventId: 'demo-pump-01-0730' }, 'ko');
        const report = await compose(source);
        const changed = structuredClone(report);
        changed.facts.find(f => f.kind === 'spares').text = '가용 300 EA';
        changed.facts[0].sources = ['fake'];
        changed.reviewAsOf = '2030-01-01T00:00:00Z';
        changed.open = [];
        const bad = audit(source, changed);
        assert.ok(bad.errors.includes('reviewAsOf'));
        assert.ok(bad.errors.includes('F1.wrongSource'));
        assert.ok(bad.errors.includes('spares.value'));
        assert.ok(bad.missing.includes('F1.citation'));
        assert.ok(bad.missing.some(m => m.endsWith('.uncertainty')));
        const shared = structuredClone(source);
        shared.facts.find(f => f.kind === 'production').text = 'LOT-WRONG';
        assert.ok(audit(shared, await compose(shared)).errors.includes('production.value'));
        const cut = structuredClone(report);
        cut.facts = cut.facts.filter(f => !report.highlights.includes(f.id));
        assert.ok(audit(source, cut).missing.some(m => m.endsWith('.fact')));
        const rendered = markdown(report).replace(/\[\^F1\]: .+/, '');
        assert.ok(audit(source, report, rendered).missing.includes('F1.citation'));
    }));

test('review masks mode, times only the displayed drafts and aborts without a result', { timeout: 30000 }, () =>
    withClient([], async (client, tools) => {
        const source = await evidence(client, tools, { eventId: 'overlap' }, 'en');
        const reports = { template: await compose(source), llm: await compose(source, model) };
        const times = [100, 1100, 8000, 11000];
        const responses = ['', 'invalid', '2', '', '1'];
        const io = { question: async () => responses.shift(), show: text => assert.doesNotMatch(text, /LLM|Template/) };
        const { records, llmMinusTemplateMs } = await review(reports, io, () => times.shift(), true);
        assert.deepEqual(records.map(r => [r.mode, r.reviewMs, r.verdict]),
            [['llm', 1000, 'revise'], ['template', 3000, 'acceptable']]);
        assert.equal(llmMinusTemplateMs, -2000);
        responses.push('', 'q');
        await assert.rejects(review(reports, io), /cancelled/);
    }));
