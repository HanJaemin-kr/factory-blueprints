'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { once } = require('node:events');
const { createServer } = require('node:http');
const path = require('node:path');
const { start } = require('../api/evidence');
const { EvidenceClient, EvidenceError } = require('./javascript');

const first = { siteId: 'factory-01', idOrigin: 'publisher', eventId: 'demo-pump-01-0730' };
const invalid = ['invalid_request', 400];
const absent = ['event_not_found', 404];
const inconsistent = ['invalid_response', null];

async function python(port, mode) {
    const executable = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
    const { stdout } = await promisify(execFile)(executable, ['-B', path.join(__dirname, 'probe.py'), port, mode], {
        env: { ...process.env, PYTHONPATH: path.join(__dirname, 'python') }, timeout: 15000
    });
    return JSON.parse(stdout);
}

async function error(pending) {
    try {
        await pending;
    } catch (e) {
        assert.ok(e instanceof EvidenceError);
        return [e.code, e.status];
    }
    assert.fail('Expected EvidenceError');
}

test('Python and JS expose identical evidence and review boundaries', { timeout: 30000 }, async t => {
    const server = await start(0);
    t.after(() => { if (server.listening) server.close(); });
    const port = server.address().port;
    const client = new EvidenceClient({ port });
    const events = await client.listEvents();
    const row = events.find(e => e.eventId === first.eventId);
    const result = {
        health: await client.health(), events,
        filtered: await client.listEvents({ siteId: 'factory-02', assetId: 'pump-01' }),
        records: await Promise.all(events.map(e => client.getEvidence(e))),
        early: await client.getEvidence(row, { reviewAsOf: '2026-05-13T08:59:59.999Z' }),
        late: await client.getEvidence(row, { reviewAsOf: '2026-05-13T18:00:00+09:00' }),
        errors: [
            await error(client.getEvidence({ ...first, siteId: 'factory-02' })),
            await error(client.getEvidence({ ...first, idOrigin: 'receiver' })),
            await error(client.getEvidence({ ...first, eventId: '../bad' })),
            await error(client.getEvidence(row, { reviewAsOf: '2026-05-11T00:00:00Z' })),
            await error(client.getEvidence(row, { reviewAsOf: '2026-05-13T09:00:00' })),
            await error(client.getEvidence({ ...row, assetId: 'motor-01' }))
        ]
    };
    assert.deepEqual(await python(port, 'sample'), result);
    assert.deepEqual(result.health, { status: 'ready', events: 7 });
    assert.equal(result.records.length, 7);
    assert.deepEqual(result.filtered.map(r => r.eventId), ['west']);
    assert.deepEqual(result.errors, [absent, absent, invalid, invalid, invalid, inconsistent]);
    assert.deepEqual(result.early.hypotheses[0].reviews, []);
    assert.match(result.late.hypotheses[0].reviews[0].workOrder, /:WO-104$/);
    assert.deepEqual(result.early.production, result.late.production);
    assert.deepEqual(result.early.stock, result.late.stock);
    await new Promise(resolve => server.close(resolve));
    assert.deepEqual(await error(client.health()), ['evidence_unavailable', null]);
    assert.deepEqual(await python(port, 'offline'), ['evidence_unavailable', null]);

    const record = result.records.find(r => r.event === row.event);
    record.hypotheses[0].reviews = result.late.hypotheses[0].reviews;
    const bad = createServer((req, res) => res.end(JSON.stringify(record)));
    bad.listen(0, '127.0.0.1');
    t.after(() => bad.close());
    await once(bad, 'listening');
    const other = bad.address().port;
    assert.deepEqual(await error(new EvidenceClient({ port: other }).getEvidence(first)), inconsistent);
    assert.deepEqual(await python(other, 'invalid'), inconsistent);
});
