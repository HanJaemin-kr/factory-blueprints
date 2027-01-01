'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Parser, Store } = require('n3');
const terms = require('../core.json');

function compileProduction(source = fs.readFileSync(path.join(__dirname, 'production.ttl'), 'utf8')) {
    const pm = 'urn:factory-blueprints:production:';
    const graph = new Store(new Parser().parse(source));
    const type = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
    const keys = {};
    const fields = {
        ProductionOrder: 'lineId orderId', Run: 'lineId runId', Lot: 'lineId lotId', Item: 'itemId',
        Warehouse: 'warehouseId', Balance: 'warehouseId snapshotId itemId',
        Reservation: 'warehouseId snapshotId itemId reservationId'
    };
    for (const [name, required] of Object.entries(fields)) {
        const values = graph.getObjects(pm + name, pm + 'key', null);
        if (!graph.countQuads(pm + name, type, 'http://www.w3.org/2002/07/owl#Class', null) ||
            values.length !== 1 || values[0].termType !== 'Literal' || values[0].value !== 'siteId ' + required) {
            throw new Error('Invalid production identity: ' + name);
        }
        keys[name] = values[0].value.split(' ');
    }
    return { namespace: terms.namespace, keys };
}

// Use only the time-filtered MES, ERP and CMMS results supplied by the flow.
function traceProduction(catalog, report) {
    const { measurement, semantics, production, inventory, equipment, maintenanceTrace } = report;
    function id(kind, data) {
        const parts = catalog.keys[kind].map(key => {
            const value = key === 'siteId' || key === 'lineId' ? measurement[key] : data[key];
            if (typeof value !== 'string' || !value.trim()) throw new Error('Missing ' + kind + ' field: ' + key);
            return encodeURIComponent(value);
        });
        return catalog.namespace + kind + ':' + parts.join(':');
    }
    function run(row) {
        return {
            id: id('Run', row), order: id('ProductionOrder', row), lot: id('Lot', row),
            usesAsset: semantics.refs.asset, start: row.start, end: row.end
        };
    }
    const trace = {
        observation: semantics.refs.event, asOf: measurement.capturedAt, line: semantics.refs.line,
        mesSnapshot: production.snapshotId, productionStatus: production.status,
        matchedRun: production.status === 'matched' ? run(production.match) : null,
        candidateRuns: production.status === 'ambiguous' ? production.candidates.map(run) : [],
        inventoryStatus: inventory.status, item: null, balance: null, component: null
    };
    if (equipment.status === 'matched' && equipment.specification === report.bearing.specificationId) {
        const actions = maintenanceTrace.actions.filter(a => a.installedPart === equipment.part &&
            Date.parse(a.completedAt) === Date.parse(equipment.installedAt));
        trace.component = { id: equipment.part, specification: equipment.specification,
            installedBy: actions.length === 1 ? actions[0].id : null };
    }
    if (!['available', 'unavailable', 'over-reserved'].includes(inventory.status)) return trace;
    if (inventory.specificationId !== report.bearing.specificationId) {
        trace.inventoryStatus = 'specification-conflict';
        return trace;
    }
    trace.item = { id: id('Item', inventory), specification: inventory.specificationId };
    trace.balance = {
        id: id('Balance', inventory), snapshotId: inventory.snapshotId,
        item: trace.item.id, warehouse: id('Warehouse', inventory), unit: inventory.unit,
        onHand: inventory.onHand, reserved: inventory.reserved, available: inventory.available,
        reservations: inventory.reservations.map(({ reservationId, quantity }) => ({
            id: id('Reservation', { ...inventory, reservationId }), quantity
        }))
    };
    return trace;
}

module.exports = { compileProduction, traceProduction };
