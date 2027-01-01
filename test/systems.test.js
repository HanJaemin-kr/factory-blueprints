'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const { createAdapter, AdapterError } = require('../adapters/mes-erp');
const { fixtures, withDemo } = require('../adapters/mes-erp/demo');
const binding = require('../adapters/mes-erp/binding.example.json');
const { replayFrames } = require('../blueprints/pump-handover/offline');

const { siteId, lineId, assetId, specificationId } = binding;
const measure = (capturedAt = '2026-05-12T17:00:00+09:00') => ({ siteId, lineId, assetId, capturedAt });
const lookup = (client, at) => client.lookup(measure(at), specificationId);

async function fixture(t, handler) {
    const server = createServer((req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1');
        const key = url.pathname.slice(1);
        const data = fixtures()[key];
        handler(key, data, req, res, url);
        if (!res.headersSent) res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => { server.close(); server.closeAllConnections(); });
    const base = 'http://127.0.0.1:' + server.address().port;
    return { binding, mes: { url: base + '/mes' }, erp: { url: base + '/erp' } };
}

test('REST preserves capture boundaries, gaps, ambiguous lots, known zero and unknown stock', () =>
    withDemo(async client => {
        const first = await lookup(client);
        assert.equal(first.measurement.capturedAt, '2026-05-12T08:00:00.000Z');
        assert.equal(first.production.match.lotId, 'LOT-A');
        assert.equal(first.inventory.reserved, 5);
        assert.equal(first.inventory.available, 3);
        assert.equal(first.inventory.source, 'rest-erp');
        assert.equal((await lookup(client, '2026-05-12T08:30:00Z')).production.match.lotId, 'LOT-B');
        const gap = await lookup(client, '2026-05-12T09:15:00Z');
        assert.equal(gap.production.status, 'unmatched');
        assert.equal(gap.inventory.available, 0);
        const overlap = await lookup(client, '2026-05-12T09:45:00Z');
        assert.deepEqual(overlap.production.candidates.map(r => r.lotId), ['LOT-C', 'LOT-D']);
        const outside = await lookup(client, '2026-05-01T00:00:00Z');
        assert.equal(outside.inventory.available, null);
        assert.equal(outside.production.status, 'outside-coverage');
    }));

test('CLI uses separate authorization and scoped GET requests without exposing tokens', async t => {
    const calls = [];
    const options = await fixture(t, (key, data, req, res, url) => {
        calls.push({ key, method: req.method, auth: req.headers.authorization, params: Object.fromEntries(url.searchParams) });
    });
    const { stdout } = await promisify(execFile)(process.execPath, [
        require.resolve('../adapters/mes-erp/lookup'), '--binding', require.resolve('../adapters/mes-erp/binding.example.json'),
        '--at', measure().capturedAt
    ], { env: { ...process.env, FB_MES_URL: options.mes.url, FB_ERP_URL: options.erp.url,
        FB_MES_TOKEN: 'test-mes-token', FB_ERP_TOKEN: 'test-erp-token' } });
    assert.equal(JSON.parse(stdout).inventory.available, 3);
    assert.doesNotMatch(stdout, /token/);
    assert.equal(calls.length, 2);
    for (const key of ['mes', 'erp']) {
        assert.deepEqual(calls.find(c => c.key === key), { key, method: 'GET', auth: 'Bearer test-' + key + '-token',
            params: { ...binding[key], at: '2026-05-12T08:00:00.000Z' } });
    }
});

test('custom fields refresh Node-RED evidence, ontology and impact without mutating the original', async t => {
    const [original] = await replayFrames([{ eventId: 'adapter-test', capturedAt: '2026-05-12T08:00:00Z' }]);
    const options = await fixture(t, (key, data, req, res, url) => {
        if (key === 'mes') {
            data.runs[0].lotId = url.searchParams.get('resource') === 'P-101' ? 'EXTERNAL-LOT' : 'BAD';
            data.operations = data.runs;
            delete data.runs;
        } else data.snapshots[0].onHand = 16;
    });
    options.mes.query = ({ machine, ...rest }) => ({ ...rest, resource: machine });
    options.mes.decode = data => ({ ...data, runs: data.operations });
    const client = createAdapter(options);
    const updated = await client.refreshReport(original);
    assert.equal(original.production.match.lotId, 'LOT-A');
    assert.equal(updated.production.source, 'rest-mes');
    assert.match(updated.productionTrace.matchedRun.lot, /:EXTERNAL-LOT$/);
    assert.equal(updated.productionTrace.balance.available, 11);
    assert.equal(updated.impact.evidence.available, 11);
    assert.equal(updated.simulated, true);
    await assert.rejects(client.refreshReport({ ...original, assetId: 'other' }), /scope_mismatch/);
});

test('reject wrong scope, bad units, partial pages and invalid snapshots without sample fallback', async t => {
    let change;
    const client = createAdapter(await fixture(t, (key, data) => change(key, data)));
    for (const [system, mutate, code] of [
        ['mes', d => d.machine = 'P-999', 'scope_mismatch'],
        ['erp', d => d.sku = 'other', 'scope_mismatch'],
        ['erp', d => d.unit = 'KG', 'invalid_unit'],
        ['mes', d => d.complete = false, 'incomplete_response'],
        ['erp', d => d.next = '/page2', 'incomplete_response'],
        ['erp', d => d.snapshots[0].reservations.push(d.snapshots[0].reservations[0]), 'invalid_response'],
        ['mes', d => d.runs[0].start = '2026-05-12', 'invalid_response'],
        ['erp', d => d.snapshots[0].onHand = -1, 'invalid_response']
    ]) {
        change = (key, data) => { if (key === system) mutate(data); };
        await assert.rejects(lookup(client), { system: system.toUpperCase(), code });
    }
});

test('invalid configuration or scope never sends a request', async t => {
    let calls = 0;
    const options = await fixture(t, () => calls++);
    for (const url of ['http://example.com', 'https://user:pass@example.com/', 'https://example.com/?key=token']) {
        assert.throws(() => createAdapter({ ...options, erp: { url } }), AdapterError);
    }
    const client = createAdapter(options);
    await assert.rejects(client.lookup(measure(), 'other'), /scope_mismatch/);
    await assert.rejects(client.lookup({ ...measure(), siteId: 'other' }, specificationId), /scope_mismatch/);
    await assert.rejects(lookup(client, 'not-a-time'), /invalid_capture_time/);
    assert.equal(calls, 0);
});

test('redirects, HTTP failures, oversized responses, invalid JSON and timeouts fail closed', async t => {
    let mode;
    const options = await fixture(t, (key, data, req, res) => {
        if (key !== 'mes') return;
        if (mode === 'timeout') {
            res.writeHead(200, { 'content-type': 'application/json' });
            res.flushHeaders();
        } else if (mode === 'invalid_json') res.writeHead(200, { 'content-type': 'application/json' }).end('private');
        else if (mode === 'too_large') res.writeHead(200, { 'content-type': 'application/json' }).end('a'.repeat(1048577));
        else res.writeHead(mode, { Location: '/erp' }).end('private');
    });
    for (mode of [302, 401, 503, 'invalid_json', 'too_large', 'timeout']) {
        options.mes.timeoutMs = mode === 'timeout' ? 100 : 5000;
        await assert.rejects(lookup(createAdapter(options)), err => {
            assert.equal(err.system, 'MES');
            assert.equal(err.code, typeof mode === 'number' ? 'http_error' : mode);
            assert.doesNotMatch(err.message, /private/);
            return true;
        });
    }
});
