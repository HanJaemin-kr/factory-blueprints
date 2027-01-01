'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const assess = require('../blueprints/pump-handover/impact');
const productionAt = require('../blueprints/pump-handover/mes');
const maintenanceAt = require('../blueprints/pump-handover/cmms');
const inventoryAt = require('../blueprints/pump-handover/erp');
const mes = require('../blueprints/pump-handover/mes.json');
const cmms = require('../blueprints/pump-handover/cmms.json');
const erp = require('../blueprints/pump-handover/erp.json');

function report(time = '08:00') {
    const measurement = {
        siteId: 'factory-01', assetId: 'pump-01', lineId: 'line-1', measurementPointId: 'pump-bearing-radial',
        capturedAt: '2026-05-12T' + time + ':00Z', simulated: true, eventId: 'abc', idOrigin: 'publisher'
    };
    const bearing = { specificationId: 'urn:factory-blueprints:bearing:A' };
    return {
        measurement, bearing, findings: [{ fault: 'outer-race' }], warnings: ['test warning'],
        production: productionAt(mes, measurement),
        inventory: inventoryAt(erp, measurement, bearing.specificationId),
        ...maintenanceAt(cmms, measurement)
    };
}

test('production and reserved stock alone never imply an affected lot', () => {
    const input = report('09:35');
    input.findings = [];
    const impact = assess(input);
    assert.equal(impact.status, 'no-finding');
    assert.deepEqual(impact.candidateRuns, []);
    assert.equal(impact.evidence.available, 0);
    assert.deepEqual(impact.checks, []);
});

test('a finding identifies a review candidate and traceable evidence, not a confirmed outcome', () => {
    const input = report();
    const before = structuredClone(input);
    const impact = assess(input);
    assert.deepEqual(input, before);
    assert.equal(impact.status, 'review');
    assert.deepEqual(impact.candidateRuns, [input.production.match]);
    assert.equal(impact.evidence.mesSnapshot, mes.snapshotId);
    assert.equal(impact.evidence.erpSnapshot, 'STOCK-01');
    assert.equal(impact.evidence.cmmsSnapshot, cmms.snapshotId);
    assert.deepEqual(impact.evidence.openOrders, ['WO-104']);
    assert.equal(impact.evidence.lastCompleted, 'WO-102');
    assert.deepEqual(impact.evidence.warnings, input.warnings);
    assert.deepEqual(impact.unknowns, ['equipment-failure', 'lot-quality', 'line-stoppage']);
});

test('a transition, a gap, an overlap and missing coverage give distinct results', () => {
    assert.equal(assess(report('08:30')).candidateRuns[0].lotId, 'LOT-B');
    const gap = assess(report('09:15'));
    assert.equal(gap.status, 'unresolved');
    assert.ok(gap.unknowns.includes('mes.unmatched'));
    const overlap = assess(report('09:45'));
    assert.equal(overlap.status, 'ambiguous');
    assert.deepEqual(overlap.candidateRuns.map(r => r.orderId), ['PO-502', 'PO-503']);
    assert.ok(assess(report('10:00')).unknowns.includes('mes.outside-coverage'));
});

test('unverified ERP and CMMS data remain unknown without hiding the MES candidate', () => {
    const input = report();
    input.inventory = { status: 'over-reserved', available: null };
    input.maintenance = { status: 'ambiguous', openOrders: [] };
    input.lastService = null;
    const impact = assess(input);
    assert.equal(impact.status, 'review');
    assert.ok(impact.unknowns.includes('erp.over-reserved'));
    assert.ok(impact.unknowns.includes('cmms.ambiguous'));
    assert.equal(impact.evidence.available, null);
    assert.equal(impact.evidence.lastCompleted, null);
    assert.ok(impact.checks.some(c => c.includes('stock balance')));
    assert.ok(assess(report('09:35')).checks.some(c => c.includes('spare availability')));
});

test('missing analysis or business evidence does not look like a clean observation', () => {
    const input = report();
    delete input.findings;
    delete input.production;
    delete input.inventory;
    delete input.maintenance;
    const impact = assess(input);
    assert.equal(impact.status, 'unresolved');
    assert.deepEqual(impact.candidateRuns, []);
    assert.deepEqual(impact.unknowns, ['analysis.missing', 'mes.missing', 'cmms.missing', 'erp.missing']);
});
