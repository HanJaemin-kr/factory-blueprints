'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { compileMaintenance, traceMaintenance } = require('../knowledge/maintenance');
const maintenanceAt = require('../blueprints/pump-handover/cmms');
const { profiles } = require('../blueprints/pump-handover/sites');

const snapshot = profiles[0].cmms;
const rows = compileMaintenance();
const completion = '2026-05-13T09:00:00Z';

function trace(capturedAt, data = snapshot, catalog = rows) {
    const measurement = { siteId: data.siteId, assetId: 'pump-01', measurementPointId: 'pump-bearing-radial', capturedAt };
    return traceMaintenance(catalog, { measurement, ...maintenanceAt(data, measurement) });
}

function change(edit) {
    const data = structuredClone(snapshot);
    edit(data.orders.find(o => o.workOrder === 'WO-104'));
    return trace(completion, data, compileMaintenance([data]));
}

test('orders are visible before completion without exposing future work or inspection results', () => {
    for (const [at, status] of [
        ['2026-05-12T07:30:00Z', undefined], ['2026-05-12T07:45:00Z', 'open'],
        ['2026-05-13T08:59:59.999Z', 'in-progress']
    ]) {
        const result = trace(at);
        assert.equal(result.orders.find(o => o.workOrder === 'WO-104')?.status, status);
        assert.equal(result.reviews.length, 0);
        assert.doesNotMatch(JSON.stringify(result), /BR-004|Confirmed|demo-pump/);
        assert.ok(result.actions.every(a => !a.fulfills.endsWith(':WO-104')));
    }
    const result = trace('2026-05-13T18:00:00+09:00');
    assert.equal(result.orders.find(o => o.workOrder === 'WO-105').status, 'cancelled');
    assert.ok(result.actions.every(a => !a.fulfills.endsWith(':WO-105')));
    assert.equal(result.reviews.length, 1);
    assert.ok(result.reviews[0].outcome.endsWith(':Confirmed'));
});

test('replacement alone carries parts but cannot confirm a failure', () => {
    const result = change(o => { delete o.review; });
    assert.ok(result.actions.some(a => a.installedPart?.endsWith(':BR-004')));
    assert.deepEqual(result.reviews, []);
    for (const outcome of ['refuted', 'inconclusive']) {
        const [review] = change(o => { o.review.outcome = outcome; o.review.note = 'Sample assessment'; }).reviews;
        assert.equal(review.outcome.split(':').pop().toLowerCase(), outcome);
    }
});

test('same work order number at another site cannot copy the review', () => {
    const west = structuredClone(profiles[1].cmms);
    west.orders[0].workOrder = 'WO-104';
    const result = trace('2026-05-12T08:00:00Z', west, compileMaintenance([snapshot, west]));
    assert.ok(result.orders[0].id.endsWith(':factory-02:WO-104'));
    assert.deepEqual(result.reviews, []);
    assert.deepEqual(trace('2026-05-14T00:00:00Z').orders, []);
});

test('reject inconsistent parts, review times, unknown terms and cancelled completions', () => {
    assert.throws(() => change(o => { o.replacement.installedPart = 'BR-001'; }), /replacement/);
    assert.throws(() => change(o => { o.review.target = 'BR-004'; }), /target/);
    assert.throws(() => change(o => { o.review.capturedAt = completion; }), /review/);
    assert.throws(() => change(o => { o.actionCode = 'guess'; }), /ActionType/);
    assert.throws(() => change(o => { o.review.outcome = 'maybe'; }), /Outcome/);
    assert.throws(() => change(o => { o.cancelledAt = completion; }), /completion/);
});

test('offline replay matches the recorded inspection to the actual earlier analyzer hypothesis', () => {
    const output = execFileSync(process.execPath, [require.resolve('../blueprints/pump-handover/compare-sites'), '--maintenance'],
        { encoding: 'utf8', timeout: 15000 });
    assert.match(output, /demo-pump-01-0730:analysis:hypothesis:0/);
    assert.match(output, /maintenance:Confirmed/);
});
