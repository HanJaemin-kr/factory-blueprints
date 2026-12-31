'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const maintenanceAt = require('../blueprints/pump-handover/cmms');
const snapshot = require('../blueprints/pump-handover/cmms.json');

function lookup(capturedAt, changes = {}, sample = snapshot) {
    return maintenanceAt(sample, {
        siteId: 'factory-01', assetId: 'pump-01', measurementPointId: 'pump-bearing-radial',
        capturedAt, receivedAt: '2026-06-01T00:00:00Z', ...changes
    });
}

test('late delivery cannot disclose later orders or transitions', () => {
    const before = lookup('2026-05-12T07:44:59.999Z');
    assert.deepEqual(before.maintenance.openOrders.map(o => o.workOrder), ['WO-105']);
    assert.equal(before.maintenance.cancelled.length, 0);
    assert.ok(!JSON.stringify(before).includes('WO-104'));
    const at = lookup('2026-05-12T07:45:00Z');
    const order = at.maintenance.openOrders.find(o => o.workOrder === 'WO-104');
    assert.equal(order.status, 'open');
    assert.ok(!('startedAt' in order || 'completedAt' in order));
    const after = lookup('2026-05-12T07:50:00Z');
    assert.deepEqual(after.maintenance.cancelled.map(o => o.workOrder), ['WO-105']);
    assert.deepEqual(after.maintenance.completed.map(o => o.workOrder), ['WO-102', 'WO-101']);
    assert.equal(after.lastService.workOrder, 'WO-102');
});

test('start and completion become visible at their exact instants across time zones', () => {
    for (const time of ['08:00:00', '08:59:59.999']) {
        const { maintenance, lastService } = lookup('2026-05-13T' + time + 'Z');
        assert.equal(maintenance.openOrders[0].status, 'in-progress');
        assert.ok(!('completedAt' in maintenance.openOrders[0]));
        assert.equal(lastService.workOrder, 'WO-102');
    }
    const { maintenance, lastService } = lookup('2026-05-13T18:00:00+09:00');
    assert.deepEqual(maintenance.openOrders, []);
    assert.equal(maintenance.completed[0].workOrder, 'WO-104');
    assert.equal(lastService.at, '2026-05-13T09:00:00Z');
    assert.equal(lastService.workOrder, 'WO-104');
});

test('no completed work differs from missing site, asset or time coverage', () => {
    const first = lookup('2026-04-02T09:30:00Z');
    assert.equal(first.maintenance.status, 'no-completion');
    assert.equal(first.lastService, null);
    assert.equal(first.maintenance.openOrders[0].workOrder, 'WO-101');
    for (const change of [{ siteId: 'elsewhere' }, { assetId: 'unknown' }, { capturedAt: snapshot.end }]) {
        const result = lookup('2026-05-12T08:00:00Z', change);
        assert.equal(result.maintenance.status, 'outside-coverage');
        assert.equal(result.lastService, null);
    }
});

test('motor point history excludes the opposite bearing and includes asset-wide work', () => {
    const copy = structuredClone(snapshot);
    copy.orders.push({ ...copy.orders[0], assetId: 'motor-01', workOrder: 'WO-200' });
    const result = lookup('2026-05-12T08:00:00Z', {
        assetId: 'motor-01', measurementPointId: 'motor-de-radial'
    }, copy);
    assert.deepEqual(result.maintenance.completed.map(o => o.workOrder), ['WO-201', 'WO-200']);
    assert.equal(result.lastService.point, 'motor-de-radial');
});

test('equal latest completion times preserve both candidates without inventing a priority', () => {
    const copy = structuredClone(snapshot);
    copy.orders.push({ ...copy.orders[1], workOrder: 'WO-999', completedAt: '2026-05-08T22:00:00+09:00' });
    const result = lookup('2026-05-12T08:00:00Z', {}, copy);
    assert.equal(result.lastService, null);
    assert.equal(result.maintenance.status, 'ambiguous');
    assert.equal(result.maintenance.completed.length, 3);
});

test('duplicate IDs, broken timelines and conflicting outcomes invalidate the lookup', () => {
    for (const patch of [{ workOrder: 'WO-101' }, { startedAt: undefined },
        { completedAt: '2026-05-08T11:30:00Z' }, { startedAt: '2026-05-08T09:00:00Z' },
        { cancelledAt: '2026-05-08T14:00:00Z' }, { openedAt: '2026-05-08T10:00:00' }]) {
        const copy = structuredClone(snapshot);
        Object.assign(copy.orders[1], patch);
        const result = lookup('2026-05-12T08:00:00Z', {}, copy);
        assert.equal(result.maintenance.status, 'invalid');
        assert.deepEqual(result.maintenance.completed, []);
        assert.equal(result.lastService, null);
    }
});
