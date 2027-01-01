'use strict';

const productionAt = require('../../blueprints/pump-handover/mes');
const inventoryAt = require('../../blueprints/pump-handover/erp');
const timestamp = require('../../blueprints/pump-handover/timestamp');
const assessImpact = require('../../blueprints/pump-handover/impact');
const { compileProduction, traceProduction } = require('../../knowledge/production');
const { describeMeasurement } = require('../../knowledge/core');
const terms = require('../../knowledge/core.json');
const { reader, AdapterError } = require('./http');

const valid = value => typeof value === 'string' && value.length > 0 && value.length <= 512 &&
    value.trim() === value && !/[\x00-\x1f]/.test(value);
const quantity = n => Number.isSafeInteger(n) && n >= 0;

function requireFields(obj, keys) {
    if (!keys.every(key => valid(obj?.[key]))) throw new Error('Missing identifier');
    return Object.fromEntries(keys.map(key => [key, obj[key]]));
}

function scope(system, data, expected) {
    if (data?.complete !== true || data.next || data.nextLink || data['@odata.nextLink']) {
        throw new AdapterError(system, 'incomplete_response');
    }
    if (Object.entries(expected).some(([k, v]) => data[k] !== v)) throw new AdapterError(system, 'scope_mismatch');
}

function interval(row, system) {
    const { snapshotId, validFrom, validTo } = row;
    if (!valid(snapshotId) || timestamp(validFrom, system) >= timestamp(validTo, system)) {
        throw new Error('Invalid snapshot');
    }
    return { snapshotId, start: validFrom, end: validTo };
}

function mesSnapshot(data, binding) {
    scope('MES', data, binding.mes);
    const { siteId, lineId, assetId } = binding;
    const seen = new Set();
    const runs = data.runs.map(row => {
        const ids = requireFields(row, ['runId', 'orderId', 'lotId']);
        if (seen.has(row.runId) || timestamp(row.start, 'MES') >= timestamp(row.end, 'MES')) {
            throw new Error('Invalid run');
        }
        seen.add(row.runId);
        return { ...ids, assetIds: [assetId], start: row.start, end: row.end };
    });
    return { ...interval(data, 'MES'), siteId, lineId, assetIds: [assetId], runs };
}

function erpSnapshot(data, binding) {
    scope('ERP', data, binding.erp);
    if (data.unit !== 'EA') throw new AdapterError('ERP', 'invalid_unit');
    const { siteId, specificationId } = binding;
    const { sku: itemId, warehouse: warehouseId } = binding.erp;
    const snapshots = data.snapshots.map(row => {
        if (!quantity(row.onHand)) throw new Error('Invalid on-hand quantity');
        const seen = new Set();
        const reservations = row.reservations.map(({ reservationId, quantity: count }) => {
            if (!valid(reservationId) || seen.has(reservationId) || !quantity(count)) throw new Error('Invalid hold');
            seen.add(reservationId);
            return { reservationId, quantity: count };
        });
        return { ...interval(row, 'ERP'), balances: [{ itemId, unit: 'EA', onHand: row.onHand, reservations }] };
    });
    return { siteId, warehouseId, items: [{ specificationId, itemId, unit: 'EA' }], snapshots };
}

function createAdapter({ binding, mes, erp }) {
    let config;
    try {
        config = {
            ...requireFields(binding, ['siteId', 'lineId', 'assetId', 'specificationId']),
            mes: requireFields(binding.mes, ['plant', 'workCenter', 'machine']),
            erp: requireFields(binding.erp, ['plant', 'warehouse', 'sku'])
        };
    } catch { throw new AdapterError('binding', 'invalid_configuration'); }

    function source(system, options, identifiers, normalize) {
        const read = reader(system, options);
        const { query = params => params, decode = data => data } = options;
        return async at => {
            try {
                const raw = await read(query({ ...identifiers, at }));
                return normalize(decode(raw), config);
            } catch (error) {
                if (error instanceof AdapterError) throw error;
                throw new AdapterError(system, 'invalid_response');
            }
        };
    }

    const readMes = source('MES', mes, config.mes, mesSnapshot);
    const readErp = source('ERP', erp, config.erp, erpSnapshot);

    async function lookup(measurement, specificationId) {
        if (specificationId !== config.specificationId ||
            ['siteId', 'lineId', 'assetId'].some(k => measurement?.[k] !== config[k])) {
            throw new AdapterError('binding', 'scope_mismatch');
        }
        let capturedAt;
        try { capturedAt = new Date(timestamp(measurement.capturedAt, 'capture')).toISOString(); }
        catch { throw new AdapterError('binding', 'invalid_capture_time'); }
        const { siteId, lineId, assetId } = config;
        const context = { siteId, lineId, assetId, capturedAt };
        const [runs, stock] = await Promise.all([readMes(capturedAt), readErp(capturedAt)]);
        const production = productionAt(runs, context);
        const inventory = inventoryAt(stock, context, specificationId);
        if (inventory.status === 'invalid') throw new AdapterError('ERP', 'invalid_response');
        return {
            measurement: context,
            production: { ...production, source: 'rest-mes' },
            inventory: { ...inventory, source: 'rest-erp' }
        };
    }

    // Use before building the handover so any downstream traces use the same snapshots.
    async function enrich(msg) {
        const { production, inventory } = await lookup(msg.measurement, msg.bearing?.specificationId);
        return { ...msg, production, inventory };
    }

    async function refreshReport(report) {
        const { measurement, semantics } = report;
        const { refs } = describeMeasurement(terms, measurement);
        if (refs.event !== semantics?.refs?.event || refs.point !== semantics.refs.point ||
            refs.line !== semantics.refs.line || timestamp(report.capturedAt, 'report') !== timestamp(measurement.capturedAt, 'capture') ||
            report.assetId !== measurement.assetId || report.simulated !== measurement.simulated) {
            throw new AdapterError('report', 'scope_mismatch');
        }
        const updated = await enrich(report);
        updated.productionTrace = traceProduction(compileProduction(), updated);
        updated.impact = assessImpact(updated);
        return updated;
    }

    return { lookup, enrich, refreshReport };
}

module.exports = { createAdapter, AdapterError };
