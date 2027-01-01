'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { withClient } = require('../mcp/evidence/client');
const { draft, markdown } = require('../agents/handover/draft');
const cases = require('../knowledge/questions/cases.json');

const eventId = 'demo-pump-01-0730';
const reviewAsOf = '2026-05-13T09:00:00Z';

test('extractive drafts preserve citations, uncertainty and inspection boundaries', { timeout: 30000 }, () =>
    withClient([], async (client, tools) => {
        const build = (options, model) => draft(client, tools, options, model);
        const before = await build({ eventId });
        assert.equal(before.mode, 'template');
        assert.doesNotMatch(markdown(before), /WO-104|BR-004/);
        assert.match(markdown(before), /미확정.*점검 결과가 없습니다/);
        const after = await build({ eventId, reviewAsOf }, (input, questions, choices) => {
            assert.ok(input.every(f => !f.sources));
            return { lead: choices.lead[0], context: choices.context[0], question: 'inspection' };
        });
        assert.equal(after.mode, 'llm');
        assert.equal(after.reviewRequired, true);
        assert.match(markdown(after), /외륜 이상 의심.*\n- WO-104.*BR-004/);
        assert.match(markdown(after), /LOT-A/);
        assert.match(markdown(after), /가용 3 EA/);
        for (const pair of cases) {
            for (const side of ['example', 'counterexample']) {
                const sample = pair[side];
                const report = await build({ eventId: sample.event, reviewAsOf: sample.reviewAsOf, language: 'en' });
                const text = markdown(report);
                assert.match(text, /Review required/);
                for (const fact of report.facts) {
                    assert.ok(text.includes(fact.text + ' [^' + fact.id + ']'));
                    assert.ok(text.includes('[^' + fact.id + ']: ' + fact.sources.join(' · ')));
                    assert.equal(report.open.includes(fact.id), fact.unresolved);
                }
            }
        }
    }));

test('invalid model output or failed lookup cannot produce a draft', { timeout: 30000 }, () =>
    withClient([], async (client, tools) => {
        const valid = { lead: 'F2', context: 'F3', question: 'inspection' };
        for (const changes of [{ lead: 'F999' }, { context: 'F2' }, { question: 'Order 10 bearings' },
            { text: 'Machine stopped' }, { question: '__proto__' }]) {
            await assert.rejects(draft(client, tools, { eventId, reviewAsOf }, () => ({ ...valid, ...changes })),
                /Invalid handover references/);
        }
        const fail = () => { throw new Error('model failed'); };
        await assert.rejects(draft(client, tools, { eventId }, fail), /model failed/);
        const missing = await draft(client, tools, { eventId: 'missing' }, fail);
        assert.equal(missing.status, 'not_found');
        assert.equal(missing.facts, undefined);
    }));
