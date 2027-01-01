'use strict';

const timestamp = require('./timestamp');

// One sample warehouse per site. Each balance lists all active reservations at that instant.
function inventoryAt(erp, measurement, specificationId) {
    const at = timestamp(measurement.capturedAt, 'ERP');
    const result = {
        source: 'sample-erp', specificationId, warehouseId: null, itemId: null, unit: null,
        snapshotId: null, onHand: null, reserved: null, available: null
    };
    const unknown = status => ({ ...result, status });
    const id = value => typeof value === 'string' && value.trim().length > 0;
    const quantity = value => Number.isSafeInteger(value) && value >= 0;
    if (!id(erp.siteId) || !id(erp.warehouseId)) return unknown('invalid');
    if (erp.siteId !== measurement.siteId) return unknown('outside-coverage');
    result.warehouseId = erp.warehouseId;
    if (!id(specificationId) || !Array.isArray(erp.items)) return unknown('invalid');
    const items = erp.items.filter(item => item?.specificationId === specificationId);
    if (!items.length) return unknown('unmapped');
    if (items.length !== 1) return unknown('ambiguous');
    const item = items[0];
    if (!id(item.itemId) || item.unit !== 'EA') return unknown('invalid');
    result.itemId = item.itemId;
    result.unit = item.unit;

    if (!Array.isArray(erp.snapshots)) return unknown('invalid');
    const active = [];
    const seen = new Set();
    for (const snapshot of erp.snapshots) {
        if (!id(snapshot?.snapshotId) || seen.has(snapshot.snapshotId)) return unknown('invalid');
        seen.add(snapshot.snapshotId);
        let start, end;
        try {
            start = timestamp(snapshot.start, 'ERP');
            end = timestamp(snapshot.end, 'ERP');
        } catch {
            return unknown('invalid');
        }
        if (start >= end) return unknown('invalid');
        if (start <= at && at < end) active.push(snapshot);
    }
    if (!active.length) return unknown('outside-coverage');
    if (active.length !== 1) return unknown('ambiguous');
    const [snapshot] = active;
    result.snapshotId = snapshot.snapshotId;
    if (!Array.isArray(snapshot.balances)) return unknown('invalid');
    const rows = snapshot.balances.filter(row => row?.itemId === item.itemId);
    if (!rows.length) return unknown('missing');
    if (rows.length !== 1) return unknown('ambiguous');
    const { unit, onHand, reservations } = rows[0];
    if (unit !== item.unit || !quantity(onHand) || !Array.isArray(reservations)) return unknown('invalid');

    const ids = new Set();
    let reserved = 0;
    for (const row of reservations) {
        if (!id(row?.reservationId) || ids.has(row.reservationId) || !quantity(row.quantity)) {
            return unknown('invalid');
        }
        ids.add(row.reservationId);
        reserved += row.quantity;
        if (!quantity(reserved)) return unknown('invalid');
    }
    const evidence = {
        ...result, reservationIds: [...ids], onHand, reserved,
        reservations: reservations.map(({ reservationId, quantity }) => ({ reservationId, quantity }))
    };
    if (reserved > onHand) return { ...evidence, status: 'over-reserved' };
    const available = onHand - reserved;
    return { ...evidence, available, status: available ? 'available' : 'unavailable' };
}

async function lookup() {
    const [assetId = 'pump-01', capturedAt = '2026-05-12T08:00:00Z', point] = process.argv.slice(2);
    const site = require('./site.json');
    const { resolvePoint } = require('./measurement');
    const { id, position } = resolvePoint(site, assetId, point);
    const query = { siteId: site.siteId, assetId, measurementPointId: id, capturedAt };
    const bearing = await require('./bearing')(require('./aas.json'), assetId, capturedAt, position);
    const inventory = inventoryAt(require('./erp.json'), query, bearing.specificationId);
    console.log(JSON.stringify({ query, bearing, inventory }, null, 2));
}

if (require.main === module) {
    lookup().catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = inventoryAt;
