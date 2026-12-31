'use strict';

const timestamp = require('./timestamp');

// Reconstruct only transitions visible at capture time. Keep lastService compatible with Grafana.
function maintenanceAt(snapshot, measurement) {
    const at = timestamp(measurement.capturedAt, 'CMMS');
    const empty = status => ({
        maintenance: {
            source: 'sample-cmms', snapshotId: snapshot.snapshotId, status,
            openOrders: [], completed: [], cancelled: []
        },
        lastService: null
    });
    const id = value => typeof value === 'string' && value.trim().length > 0;
    const time = value => timestamp(value, 'CMMS');
    const optional = value => value === undefined ? Infinity : time(value);
    if (!id(snapshot.siteId) || !id(snapshot.snapshotId) || !Array.isArray(snapshot.assetIds) ||
        !Array.isArray(snapshot.orders)) return empty('invalid');

    const result = empty('no-completion');
    const { maintenance } = result;
    const seen = new Set();
    try {
        const from = time(snapshot.start);
        const until = time(snapshot.end);
        if (from >= until) return empty('invalid');
        if (measurement.siteId !== snapshot.siteId || !snapshot.assetIds.includes(measurement.assetId) ||
            at < from || at >= until) return empty('outside-coverage');

        for (const order of snapshot.orders) {
            if (!id(order?.assetId)) return empty('invalid');
            if (order.assetId !== measurement.assetId) continue;
            const { workOrder, assetId, point, task, openedAt, startedAt, completedAt, cancelledAt } = order;
            if (!id(workOrder) || !id(task) || seen.has(workOrder) ||
                (point !== undefined && !id(point))) return empty('invalid');
            seen.add(workOrder);
            if (point !== undefined && point !== measurement.measurementPointId) continue;

            const opened = time(openedAt);
            if (opened > at) continue;
            const started = optional(startedAt);
            const completed = optional(completedAt);
            const cancelled = optional(cancelledAt);
            if (started < opened || completed < started || cancelled < opened ||
                (started < Infinity && cancelled < started) ||
                (completed < Infinity && cancelled < Infinity)) return empty('invalid');

            const visible = { workOrder, assetId, task, openedAt };
            if (point !== undefined) visible.point = point;
            if (started <= at) visible.startedAt = startedAt;
            if (completed <= at) {
                maintenance.completed.push({ ...visible, completedAt });
            } else if (cancelled <= at) {
                maintenance.cancelled.push({ ...visible, cancelledAt });
            } else {
                maintenance.openOrders.push({ ...visible, status: started <= at ? 'in-progress' : 'open' });
            }
        }
    } catch (error) {
        if (error.message !== 'Invalid CMMS timestamp') throw error;
        return empty('invalid');
    }

    const history = maintenance.completed;
    history.sort((a, b) => time(b.completedAt) - time(a.completedAt));
    if (!history.length) return result;
    if (history.length > 1 && time(history[0].completedAt) === time(history[1].completedAt)) {
        maintenance.status = 'ambiguous';
        return result;
    }
    const { assetId, point, task, workOrder, completedAt } = history[0];
    maintenance.status = 'matched';
    result.lastService = { assetId, workOrder, task, at: completedAt };
    if (point !== undefined) result.lastService.point = point;
    return result;
}

if (require.main === module) {
    const [assetId = 'pump-01', capturedAt = '2026-05-12T08:00:00Z', point] = process.argv.slice(2);
    const site = require('./site.json');
    const { id } = require('./measurement').resolvePoint(site, assetId, point);
    const query = { siteId: site.siteId, assetId, measurementPointId: id, capturedAt };
    console.log(JSON.stringify({ query, ...maintenanceAt(require('./cmms.json'), query) }, null, 2));
}

module.exports = maintenanceAt;
