'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const inventoryAt = require('../blueprints/pump-handover/erp');
const sample = require('../blueprints/pump-handover/erp.json');

const measurement = {
    siteId: 'factory-01', capturedAt: '2026-05-12T08:00:00Z', receivedAt: '2026-05-14T00:00:00Z'
};
const spec = 'urn:factory-blueprints:bearing:A';

test('subtract active reservations and retain evidence without modifying ERP data', () => {
    const copy = structuredClone(sample);
    const result = inventoryAt(copy, measurement, spec);
    assert.equal(result.status, 'available');
    assert.equal(result.itemId, 'BRG-A');
    assert.equal(result.warehouseId, 'MRO-01');
    assert.equal(result.unit, 'EA');
    assert.equal(result.onHand, 8);
    assert.equal(result.reserved, 5);
    assert.equal(result.available, 3);
    assert.deepEqual(result.reservationIds, ['RES-1A1', 'RES-1A2']);
    assert.deepEqual(copy, sample);
});

test('capture time selects one balance at the exact change even for a late delivery', () => {
    const at = capturedAt => inventoryAt(sample, { ...measurement, capturedAt }, spec);
    assert.equal(at('2026-05-12T08:59:59.999Z').snapshotId, 'STOCK-01');
    const next = at('2026-05-12T18:00:00+09:00');
    assert.equal(next.snapshotId, 'STOCK-02');
    assert.equal(next.status, 'unavailable');
    assert.equal(next.available, 0);
    assert.equal(at('2026-05-12T07:29:59Z').status, 'outside-coverage');
    assert.equal(at('2026-05-13T10:00:00Z').available, null);
});

test('missing coverage and unrecognized parts never reuse a balance from another site or item', () => {
    const other = inventoryAt(sample, { ...measurement, siteId: 'factory-02' }, spec);
    assert.equal(other.status, 'outside-coverage');
    assert.equal(other.available, null);
    assert.equal(inventoryAt(sample, measurement, spec + '-other').status, 'unmapped');
    const copy = structuredClone(sample);
    copy.snapshots[0].balances.shift();
    const result = inventoryAt(copy, measurement, spec);
    assert.equal(result.status, 'missing');
    assert.equal(result.available, null);
});

test('empty stock, no reservations and over-reservation are distinct', () => {
    const copy = structuredClone(sample);
    const row = copy.snapshots[0].balances[0];
    row.onHand = 4;
    const over = inventoryAt(copy, measurement, spec);
    assert.equal(over.status, 'over-reserved');
    assert.equal(over.reserved, 5);
    assert.equal(over.available, null);
    row.reservations = [];
    assert.equal(inventoryAt(copy, measurement, spec).available, 4);
    row.onHand = 0;
    assert.equal(inventoryAt(copy, measurement, spec).available, 0);
});

test('duplicate mappings, overlapping snapshots and competing balances remain ambiguous', () => {
    for (const change of [
        data => data.items.push({ ...data.items[0], itemId: 'BRG-X' }),
        data => data.snapshots.push({ ...data.snapshots[0], snapshotId: 'other' }),
        data => data.snapshots[0].balances.push(data.snapshots[0].balances[0])
    ]) {
        const copy = structuredClone(sample);
        change(copy);
        const result = inventoryAt(copy, measurement, spec);
        assert.equal(result.status, 'ambiguous');
        assert.equal(result.available, null);
    }
});

test('bad units, invalid intervals and unsafe counts cannot produce an available quantity', () => {
    for (const change of [
        row => { row.onHand = -1; },
        row => { row.unit = 'BOX'; },
        row => { row.reservations = null; },
        row => { row.reservations[0].quantity = 0.5; },
        row => { row.reservations[0].quantity = Number.MAX_SAFE_INTEGER; },
        row => row.reservations.push(row.reservations[0]),
        (_, snapshot) => { snapshot.start = '2026-02-30T05:00:00Z'; },
        (_, snapshot) => { snapshot.start = snapshot.end; }
    ]) {
        const copy = structuredClone(sample);
        change(copy.snapshots[0].balances[0], copy.snapshots[0]);
        const result = inventoryAt(copy, measurement, spec);
        assert.equal(result.status, 'invalid');
        assert.equal(result.available, null);
    }
});
