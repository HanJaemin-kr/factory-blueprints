'use strict';

const timestamp = require('./timestamp');

// Embedded in the flow too. Never infer production from the last maintenance order.
function productionAt(snapshot, measurement) {
    const time = value => timestamp(value, 'MES');
    const at = time(measurement.capturedAt);
    const result = {
        source: 'sample-mes', snapshotId: snapshot.snapshotId,
        status: 'outside-coverage', match: null, candidates: []
    };
    const validId = id => typeof id === 'string' && id.trim().length > 0;
    const assets = list => Array.isArray(list) && list.length > 0 && list.every(validId);
    const from = time(snapshot.start);
    const until = time(snapshot.end);
    if (from >= until || ![snapshot.snapshotId, snapshot.siteId, snapshot.lineId].every(validId) ||
        !assets(snapshot.assetIds) || !Array.isArray(snapshot.runs)) throw new Error('Invalid MES snapshot');

    if (measurement.siteId !== snapshot.siteId || measurement.lineId !== snapshot.lineId ||
        !snapshot.assetIds.includes(measurement.assetId) || at < from || at >= until) return result;

    const seen = new Set();
    for (const run of snapshot.runs) {
        const { runId, orderId, lotId, start, end, assetIds } = run;
        const begin = time(start);
        const stop = time(end);
        if (![runId, orderId, lotId].every(validId) || seen.has(runId) || !assets(assetIds) ||
            !assetIds.every(id => snapshot.assetIds.includes(id)) || begin >= stop) {
            throw new Error('Invalid MES run: ' + runId);
        }
        seen.add(runId);
        if (assetIds.includes(measurement.assetId) && begin <= at && at < stop) {
            result.candidates.push({ runId, orderId, lotId, start, end });
        }
    }

    if (result.candidates.length === 1) {
        result.status = 'matched';
        result.match = result.candidates.pop();
    } else {
        result.status = result.candidates.length ? 'ambiguous' : 'unmatched';
    }
    return result;
}

if (require.main === module) {
    const [assetId = 'pump-01', capturedAt = '2026-05-12T08:00:00Z'] = process.argv.slice(2);
    const { siteId, lineId } = require('./site.json');
    const query = { siteId, lineId, assetId, capturedAt };
    console.log(JSON.stringify({ query, production: productionAt(require('./mes.json'), query) }, null, 2));
}

module.exports = productionAt;
