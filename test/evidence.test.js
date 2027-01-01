'use strict';

const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const Ajv = require('ajv/dist/2020');
const { start } = require('../api/evidence');
const spec = require('../api/evidence/openapi.json');
const { checkAnswer } = require('../knowledge/questions');
const cases = require('../knowledge/questions/cases.json');

let server, base, events;
const ajv = new Ajv({ strict: false });
const validators = new Map();
const original = '/v1/events/factory-01/publisher/demo-pump-01-0730';

async function request(path, schema, status = 200, method = 'GET') {
    const response = await fetch(base + path, { method });
    assert.equal(response.status, status, path);
    assert.ok(response.headers.get('content-type').startsWith('application/json'));
    if (status === 405) assert.equal(response.headers.get('allow'), 'GET');
    const body = await response.json();
    if (schema) {
        if (!validators.has(schema)) validators.set(schema, ajv.compile({
            components: spec.components, $ref: '#/components/schemas/' + schema
        }));
        const valid = validators.get(schema);
        assert.ok(valid(body), JSON.stringify(valid.errors));
    }
    return body;
}

before(async () => {
    server = await start(0);
    base = 'http://127.0.0.1:' + server.address().port;
    events = (await request('/v1/events', 'Events')).events;
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
});

test('loopback server exposes a read-only contract and scoped event links', async () => {
    assert.equal(server.address().address, '127.0.0.1');
    assert.deepEqual(await request('/health', 'Health'), { status: 'ready', events: 7 });
    assert.deepEqual(await request('/openapi.json'), spec);
    assert.ok(Object.values(spec.paths).every(path => Object.keys(path).join() === 'get'));
    assert.equal(events.length, 7);
    assert.equal(new Set(events.map(row => row.href)).size, 7);
    const west = await request('/v1/events?siteId=factory-02&assetId=pump-01', 'Events');
    assert.equal(west.count, 1);
    assert.equal(west.events[0].eventId, 'west');
    assert.equal((await request('/v1/events?assetId=unknown', 'Events')).count, 0);
    for (const summary of events) {
        const details = await request(summary.href, 'Evidence');
        assert.deepEqual(details.summary, summary);
        assert.equal(details.event, summary.event);
        assert.equal(details.simulated, true);
        assert.equal(details.analysis.metrics['BPFO.freq'].unit, 'Hz');
        assert.doesNotMatch(JSON.stringify(details), /"samples"|"deliveryContent"|"values"|"token"/);
    }
});

test('all field questions and counterexamples hold over HTTP', async () => {
    for (const pair of cases) {
        for (const side of ['example', 'counterexample']) {
            const { event, reviewAsOf } = pair[side];
            const { href } = events.find(e => e.eventId === event);
            const path = reviewAsOf ? href + '?reviewAsOf=' + encodeURIComponent(reviewAsOf) : href;
            const result = await request(path, 'Evidence');
            assert.deepEqual(checkAnswer(pair, side, result).differences, [], pair.id + ' ' + side);
        }
    }
});

test('later reviews cannot leak into earlier responses or change capture evidence', async () => {
    const before = await request(original, 'Evidence');
    const after = await request(original + '?reviewAsOf=2026-05-13T18:00:00%2B09:00', 'Evidence');
    assert.doesNotMatch(JSON.stringify(before), /WO-104|BR-004|Confirmed/);
    assert.equal(after.reviewAsOf, '2026-05-13T09:00:00.000Z');
    assert.equal(after.hypotheses[0].status, 'suspected');
    assert.equal(before.hypotheses[0].confidence, 'high');
    assert.ok(before.hypotheses[0].rule.endsWith(':OuterRaceRule'));
    assert.ok(before.hypotheses[0].method.endsWith(':EnvelopeHarmonics'));
    assert.ok(before.hypotheses[0].evidence.startsWith(before.analysis.id + ':evidence:'));
    assert.ok(after.hypotheses[0].reviews[0].workOrder.endsWith(':WO-104'));
    for (const key of ['source', 'production', 'stock', 'analysis']) assert.deepEqual(after[key], before[key]);
    assert.deepEqual(await request(original, 'Evidence'), before);
});

test('wrong scopes, invalid cutoffs and unrecognized filters fail explicitly', async () => {
    for (const path of [original.replace('factory-01', 'factory-02'), original.replace('publisher', 'receiver'),
        '/v1/events/factory-01/publisher/missing', '/v1/raw']) {
        await request(path, 'Error', 404);
    }
    for (const path of [original + '?reviewAsOf=2026-05-11T00:00:00Z',
        original + '?reviewAsOf=2026-05-13T09:00:00', original + '?reviewAsOf=2026-02-30T12:00:00Z',
        original + '?reviewAsOf=', original + '?raw=true', original.replace('publisher', 'other'),
        '/v1/events?siteId=factory-01&siteId=factory-02', '/v1/events?assetId=%2F', '/v1/events?query=all']) {
        await request(path, 'Error', 400);
    }
});

test('write methods are rejected without changing the original event', async () => {
    const before = await request(original, 'Evidence');
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
        const body = await request(original, 'Error', 405, method);
        assert.equal(body.error.code, 'method_not_allowed');
    }
    assert.deepEqual(await request(original, 'Evidence'), before);
});
