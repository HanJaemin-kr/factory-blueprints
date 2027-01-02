'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isDeepStrictEqual } = require('node:util');
const { ask, render } = require('../agents/manufacturing');
const { withClient } = require('../mcp/evidence/client');
const { checkAnswer } = require('../knowledge/questions');
const cases = require('../knowledge/questions/cases.json');
const { plan } = require('../agents/manufacturing/plan');
const phrasings = require('../agents/manufacturing/questions.json');

const eventId = 'demo-pump-01-0730';
const reviewAsOf = '2026-05-13T09:00:00Z';
const route = result => result.trace.map(step => step.name);

function routed([question, expected]) {
    const result = plan(question);
    const actual = result.status === 'planned' ? result.matches.map(m => m.domain).sort() : result.status;
    return { question, actual, expected };
}

test('route everyday phrasings and separate commands from questions about records', () => {
    for (const { question, actual, expected } of phrasings.regression.map(routed)) {
        assert.deepEqual(actual, expected, question);
    }
});

// Written after the phrases were fixed. Keep these out of intents.json so the score stays honest.
test('unseen phrasings do not fall below the recorded baseline', () => {
    const correct = phrasings.unseen.map(routed).filter(r => isDeepStrictEqual(r.actual, r.expected));
    assert.ok(correct.length >= 9, correct.length + '/' + phrasings.unseen.length);
});

test('reject unsafe, conflicting or unsupported requests before any tool call', async () => {
    for (const [question, status, options] of [
        ['재고 3개 발주해줘', 'read_only'], ['작업지시 생성', 'read_only'],
        ['Delete the work order', 'read_only'], ['weather', 'unsupported'],
        ['펌프 1호 재고', 'needs_selection', { assetId: 'motor-01' }],
        ['어제 생산 LOT', 'invalid_time'], ['stock', 'invalid_time', { reviewAsOf }],
        ['maintenance', 'invalid_time', { capturedAt: '2026-05-12' }]
    ]) {
        const result = await ask(null, [], question, options);
        assert.equal(result.status, status, question);
        assert.deepEqual(route(result), []);
    }
});

test('agent selects scoped MCP tools and separates observation and inspection time', { timeout: 30000 }, () =>
    withClient([], async (client, tools) => {
        const query = (question, options) => ask(client, tools, question, options);
        const many = await query('펌프 1호 재고');
        assert.equal(many.status, 'needs_selection');
        assert.ok(many.candidates.length > 1);
        assert.deepEqual(route(many), ['list_events']);
        assert.equal((await query('stock', { eventId: 'unknown' })).status, 'not_found');
        assert.equal((await query('diagnosis', { eventId, reviewAsOf: '2026-05-11T00:00:00Z' })).status, 'invalid_time');
        const west = await query('사업장 2 펌프 1호 재고');
        assert.match(render(west), /SP-77.*가용 4/);
        const zero = await query('Which spares were available?', { eventId: 'motor-nde' });
        assert.match(render(zero), /available 0 EA/);
        assert.deepEqual(route(zero), ['list_events', 'get_spare_context']);
        const overlap = await query('생산 LOT', { eventId: 'overlap' });
        assert.equal(overlap.status, 'partial');
        assert.match(render(overlap), /확정 불가.*LOT-C.*LOT-D/);
        assert.deepEqual(route(overlap), ['list_events', 'get_production_context']);
        const early = await query('Was the bearing confirmed?', { eventId });
        assert.deepEqual(route(early), ['list_events', 'get_diagnosis_reviews']);
        assert.equal(early.status, 'partial');
        assert.doesNotMatch(render(early), /WO-104/);
        const later = await query('진동 이상과 생산 LOT', { assetId: 'pump-01', siteId: 'factory-01',
            capturedAt: '2026-05-12T16:30:00+09:00', reviewAsOf });
        assert.deepEqual(route(later), ['list_events', 'get_diagnosis_reviews', 'get_production_context']);
        assert.match(render(later), /WO-104.*확인.*BR-001 → BR-004/);
        assert.match(render(later), /LOT-A/);
        assert.equal(later.trace[2].args.reviewAsOf, undefined);
        for (const pair of cases) {
            for (const side of ['example', 'counterexample']) {
                const sample = pair[side];
                const question = side === 'example' ? '진단과 정비 결과, 생산 LOT와 재고' : 'Maintenance, production and stock';
                const r = await query(question, { eventId: sample.event, reviewAsOf: sample.reviewAsOf });
                assert.deepEqual(route(r), ['list_events', 'get_event_evidence']);
                assert.deepEqual(checkAnswer(pair, side, r.evidence).differences, [], pair.id + side);
                assert.ok(r.facts.every(f => f.sources.includes(r.summary.event) && !/undefined|NaN/.test(f.text)));
            }
        }
        const tampered = { callTool: async request => {
            const result = await client.callTool(request);
            if (request.name === 'get_diagnosis_reviews') result.structuredContent.summary.assetId = 'other';
            return result;
        } };
        const failed = await ask(tampered, tools, 'maintenance', { eventId });
        assert.equal(failed.status, 'unavailable');
        assert.equal(failed.facts, undefined);
        assert.equal((await ask(client, [], 'stock')).status, 'unavailable');
    }));
