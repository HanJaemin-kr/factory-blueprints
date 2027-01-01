'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../api/evidence');
const { withClient } = require('../mcp/evidence/client');
const { checkAnswer } = require('../knowledge/questions');
const cases = require('../knowledge/questions/cases.json');

const first = { siteId: 'factory-01', idOrigin: 'publisher', eventId: 'demo-pump-01-0730' };
const cutoff = '2026-05-13T18:00:00+09:00';

async function read(client, name, args) {
    const response = await client.callTool({ name, arguments: args });
    assert.ok(!response.isError, response.content[0].text);
    assert.deepEqual(response.structuredContent, JSON.parse(response.content[0].text));
    return response.structuredContent;
}

async function expectError(client, name, args, code) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent, undefined);
    assert.equal(JSON.parse(result.content[0].text).code, code);
}

async function verify(client, tools) {
    assert.deepEqual(tools.map(t => t.name).sort(), [
        'get_diagnosis_reviews', 'get_event_evidence', 'get_production_context',
        'get_spare_context', 'list_events'
    ]);
    for (const tool of tools) {
        assert.equal(tool.annotations.readOnlyHint, true);
        assert.equal(tool.annotations.destructiveHint, false);
        assert.equal(tool.inputSchema.additionalProperties, false);
        assert.equal(tool.outputSchema.type, 'object');
    }
    const { events } = await read(client, 'list_events', {});
    assert.equal(events.length, 7);
    const west = await read(client, 'list_events', { siteId: 'factory-02', assetId: 'pump-01' });
    assert.equal(west.count, 1);
    assert.equal(west.events[0].eventId, 'west');
    for (const pair of cases) {
        for (const side of ['example', 'counterexample']) {
            const { event, reviewAsOf } = pair[side];
            const { siteId, idOrigin, eventId } = events.find(e => e.eventId === event);
            const result = await read(client, 'get_event_evidence', { siteId, idOrigin, eventId, reviewAsOf });
            assert.deepEqual(checkAnswer(pair, side, result).differences, [], pair.id + ' ' + side);
        }
    }
    const production = await read(client, 'get_production_context', { ...first, eventId: 'overlap' });
    assert.equal(production.production.match, null);
    assert.equal(production.production.candidates.length, 2);
    assert.equal(production.stock, undefined);
    const spares = await read(client, 'get_spare_context', { ...first, eventId: 'motor-nde' });
    assert.equal(spares.stock.available, 0);
    assert.equal(spares.hypotheses, undefined);
    const later = await read(client, 'get_diagnosis_reviews', { ...first, reviewAsOf: cutoff });
    assert.equal(later.reviewAsOf, '2026-05-13T09:00:00.000Z');
    assert.ok(later.hypotheses[0].reviews[0].workOrder.endsWith(':WO-104'));
    assert.equal(later.hypotheses[0].status, 'suspected');
    const original = await read(client, 'get_diagnosis_reviews', first);
    assert.deepEqual(original.hypotheses[0].reviews, []);
    assert.doesNotMatch(JSON.stringify(original), /WO-104|BR-004|Confirmed|"samples"|"values"/);

    await expectError(client, 'update_order', first, 'unknown_tool');
    await expectError(client, 'list_events', { url: 'unused' }, 'invalid_request');
    await expectError(client, 'get_spare_context', { ...first, reviewAsOf: cutoff }, 'invalid_request');
    await expectError(client, 'get_event_evidence', { eventId: first.eventId }, 'invalid_request');
    await expectError(client, 'get_event_evidence', { ...first, siteId: 'factory-02' }, 'event_not_found');
    await expectError(client, 'get_event_evidence', { ...first, reviewAsOf: '2026-05-11T00:00:00Z' }, 'invalid_request');
    await expectError(client, 'get_event_evidence', { ...first, reviewAsOf: 'invalid' }, 'invalid_request');
}

test('stdio client discovers read-only tools and checks 20 offline answers', { timeout: 30000 }, async () => {
    await withClient([], verify);
});

test('stdio client checks the same cases over HTTP and never falls back after disconnect', { timeout: 30000 }, async t => {
    const server = await start(0);
    t.after(() => { if (server.listening) server.close(); });
    await withClient(['--api-port', String(server.address().port)], async (client, tools) => {
        await verify(client, tools);
        await new Promise(resolve => server.close(resolve));
        await expectError(client, 'get_event_evidence', first, 'evidence_unavailable');
    });
});
