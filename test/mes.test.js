'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const productionAt = require('../blueprints/pump-handover/mes');
const snapshot = require('../blueprints/pump-handover/mes.json');

function lookup(time, changes = {}, data = snapshot) {
    return productionAt(data, {
        siteId: 'factory-01', lineId: 'line-1', assetId: 'pump-01',
        capturedAt: '2026-05-12T' + time, receivedAt: '2026-05-14T08:00:00Z', ...changes
    });
}

test('one production order can change lots at a precise instant despite late delivery', () => {
    const before = lookup('08:29:59.999Z');
    const after = lookup('17:30:00+09:00');
    assert.equal(before.status, 'matched');
    assert.equal(before.match.orderId, 'PO-501');
    assert.equal(before.match.lotId, 'LOT-A');
    assert.equal(after.match.orderId, 'PO-501');
    assert.equal(after.match.lotId, 'LOT-B');
    assert.equal(before.match.end, after.match.start);
    assert.equal(after.match.runId, 'RUN-02');
    assert.equal(after.snapshotId, snapshot.snapshotId);
    assert.deepEqual(after.candidates, []);
});

test('match production by site, line and equipment even when runs are simultaneous', () => {
    assert.equal(lookup('08:00:00Z', { assetId: 'motor-01' }).match.lotId, 'LOT-A');
    assert.equal(lookup('08:00:00Z', { assetId: 'pump-02' }).match.lotId, 'LOT-E');
    for (const change of [{ siteId: 'other' }, { lineId: 'other' }, { assetId: 'unknown' }]) {
        assert.equal(lookup('08:00:00Z', change).status, 'outside-coverage');
    }
});

test('coverage and gaps use half-open intervals and do not imply line stoppage', () => {
    assert.equal(lookup('07:29:59.999Z').status, 'outside-coverage');
    assert.equal(lookup('07:30:00Z').status, 'matched');
    assert.equal(lookup('10:00:00Z').status, 'outside-coverage');
    const gap = lookup('09:15:00Z');
    assert.equal(gap.status, 'unmatched');
    assert.equal(gap.match, null);
    assert.deepEqual(gap.candidates, []);
    assert.equal(lookup('09:25:00Z').match.lotId, 'LOT-C');
});

test('overlap preserves both run IDs without choosing a production order', () => {
    const overlap = lookup('09:40:00Z');
    assert.equal(overlap.status, 'ambiguous');
    assert.equal(overlap.match, null);
    assert.deepEqual(overlap.candidates.map(run => run.runId), ['RUN-03', 'RUN-04']);
    assert.equal(lookup('09:50:00Z').match.orderId, 'PO-502');
});

test('invalid MES records cannot become plausible matches', () => {
    for (const patch of [{ lotId: '' }, { runId: 'RUN-02' }, { assetIds: ['unknown'] },
        { end: '2026-05-12T07:30:00Z' }, { start: '2026-05-12T07:30:00' },
        { start: '2026-02-30T07:30:00Z' }]) {
        const copy = structuredClone(snapshot);
        Object.assign(copy.runs[0], patch);
        assert.throws(() => lookup('08:00:00Z', {}, copy), /Invalid MES/);
    }
});
