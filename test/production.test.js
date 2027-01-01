'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { compileProduction, traceProduction } = require('../knowledge/production');
const productionAt = require('../blueprints/pump-handover/mes');
const inventoryAt = require('../blueprints/pump-handover/erp');
const mes = require('../blueprints/pump-handover/mes.json');
const erp = require('../blueprints/pump-handover/erp.json');
const catalog = compileProduction();
const specificationId = erp.items[0].specificationId;

function input(time = '08:00', stock = erp) {
    const measurement = { siteId: mes.siteId, lineId: mes.lineId, assetId: 'pump-01',
        capturedAt: '2026-05-12T' + time + ':00Z' };
    return {
        measurement, semantics: { refs: { event: 'urn:test:event', asset: 'urn:test:asset', line: 'urn:test:line' } },
        production: productionAt(mes, measurement), inventory: inventoryAt(stock, measurement, specificationId),
        bearing: { specificationId }, equipment: { status: 'unmapped' }, maintenanceTrace: { actions: [] }
    };
}

test('MES transition changes run and lot but preserves the production order', () => {
    const first = traceProduction(catalog, input('08:29')).matchedRun;
    const second = traceProduction(catalog, input('08:30')).matchedRun;
    assert.notEqual(first.id, second.id);
    assert.notEqual(first.lot, second.lot);
    assert.equal(first.order, second.order);
    assert.ok(second.order.endsWith(':PO-501'));
});

test('MES gaps and overlapping runs remain distinct even with zero free stock', () => {
    const gap = traceProduction(catalog, input('09:15'));
    assert.equal(gap.productionStatus, 'unmatched');
    assert.equal(gap.matchedRun, null);
    assert.deepEqual(gap.candidateRuns, []);
    const overlap = traceProduction(catalog, input('09:45'));
    assert.equal(overlap.matchedRun, null);
    assert.deepEqual(overlap.candidateRuns.map(r => r.lot.split(':').pop()), ['LOT-C', 'LOT-D']);
    assert.equal(overlap.balance.available, 0);
});

test('reservations retain individual counts and snapshot scope, with unknown stock distinct from zero', () => {
    const first = traceProduction(catalog, input());
    assert.deepEqual(first.balance.reservations.map(r => r.quantity), [3, 2]);
    assert.equal(first.balance.available, 3);
    assert.equal(first.component, null);
    const stock = structuredClone(erp);
    stock.snapshots[1].balances[0].reservations[0].reservationId = 'RES-1A1';
    const next = traceProduction(catalog, input('09:00', stock));
    assert.equal(next.item.id, first.item.id);
    assert.notEqual(next.balance.id, first.balance.id);
    assert.notEqual(next.balance.reservations[0].id, first.balance.reservations[0].id);
    stock.snapshots[0].balances[0].onHand = 1;
    const over = traceProduction(catalog, input('08:00', stock));
    assert.equal(over.inventoryStatus, 'over-reserved');
    assert.equal(over.balance.available, null);
    stock.snapshots[0].balances = [];
    assert.equal(traceProduction(catalog, input('08:00', stock)).balance, null);
});

test('site scope, escaped keys and conflicting specifications prevent false joins', () => {
    const data = input();
    data.production.match.lotId = 'A:B';
    const first = traceProduction(catalog, data);
    assert.ok(first.matchedRun.lot.endsWith(':A%3AB'));
    data.measurement.siteId = 'factory-02';
    const second = traceProduction(catalog, data);
    assert.notEqual(first.matchedRun.lot, second.matchedRun.lot);
    assert.notEqual(first.item.id, second.item.id);
    data.inventory.specificationId = 'urn:other';
    const conflict = traceProduction(catalog, data);
    assert.equal(conflict.inventoryStatus, 'specification-conflict');
    assert.equal(conflict.balance, null);
});

test('ontology rejects missing site or snapshot scope', () => {
    const ttl = fs.readFileSync(require.resolve('../knowledge/production/production.ttl'), 'utf8');
    assert.throws(() => compileProduction(ttl.replace('siteId lineId lotId', 'lineId lotId')), /identity: Lot/);
    assert.throws(() => compileProduction(ttl.replace('snapshotId itemId', 'itemId')), /identity: Balance/);
});
