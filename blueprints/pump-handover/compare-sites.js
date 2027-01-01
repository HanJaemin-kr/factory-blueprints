'use strict';

// Exercise the same offline flow as the editor. Scenario changes stay in this process.
const { once } = require('node:events');
const helper = require('node-red-node-test-helper');
const flow = require('./flows.json');

const { withFlow, replayFrames } = require('./offline');

async function maintenanceDemo() {
    const reports = await replayFrames([
        { eventId: 'demo-pump-01-0730', capturedAt: '2026-05-12T07:30:00Z' },
        { eventId: 'demo-in-progress', capturedAt: '2026-05-13T08:30:00Z', scenario: 'baseline' },
        { eventId: 'demo-completed', capturedAt: '2026-05-13T09:00:00Z', scenario: 'baseline' }
    ]);
    const [first, , last] = reports;
    const review = last.maintenanceTrace.reviews[0];
    const hypothesis = first.diagnosis.hypotheses.find(h => h.id === review?.reviews);
    if (!hypothesis || hypothesis.mode !== review.mode || hypothesis.target !== review.target) {
        throw new Error('Inspection does not match the original hypothesis');
    }
    console.table(reports.map(({ maintenanceTrace: trace, equipment }) => ({
        utc: trace.asOf, fitted: equipment.part.split(':').pop(),
        order: trace.orders.find(o => o.workOrder === 'WO-104')?.status ?? 'not opened',
        reviews: trace.reviews.length
    })));
    const action = last.maintenanceTrace.actions.find(a => a.records === review.id);
    console.log(JSON.stringify({ hypothesis, action, review }, null, 2));
}

async function compare() {
    if (process.argv.includes('--maintenance')) return maintenanceDemo();
    const productionDemo = process.argv.includes('--production');
    const impactDemo = process.argv.includes('--impact');
    const scenarios = flow.filter(n => n.type === 'inject' && n.props.some(p => p.p === 'siteId'));
    const diagnosisDemo = process.argv.includes('--diagnosis');
    if (diagnosisDemo) {
        scenarios.length = 0;
        for (const name of ['pump-01 / Baseline', 'pump-01 / Bearing impacts']) {
            scenarios.push(flow.find(n => n.name === name));
        }
    } else if (impactDemo || productionDemo) {
        scenarios.unshift(flow.find(n => n.name === 'pump-01 / Baseline'));
        scenarios.push(flow.find(n => n.name === 'motor-01 NDE / Bearing impacts'));
        const instants = ['08:30', '09:15', '09:45'].map(t => '2026-05-12T' + t + ':00Z');
        if (productionDemo) instants.push('2026-05-13T09:00:00Z');
        for (const [index, instant] of instants.entries()) {
            const inject = structuredClone(flow.find(n => n.name === 'pump-01 / Bearing impacts'));
            inject.id = 'demo' + index;
            inject.props.find(p => p.p === 'capturedAt').v = instant;
            flow.push(inject);
            scenarios.push(inject);
        }
    }
    await withFlow(flow, async output => {
        const rows = [];
        for (const inject of scenarios) {
            const pending = once(helper.getNode(output.id), 'input', { signal: AbortSignal.timeout(5000) });
            helper.getNode(inject.id).receive({});
            const [{ payload: report }] = await pending;
            const { measurement, siteMapping, production, inventory, lastService } = report;
            if (diagnosisDemo) {
                console.log(JSON.stringify(report.diagnosis, null, 2));
                continue;
            }
            if (productionDemo) {
                const trace = report.productionTrace;
                const runs = trace.matchedRun ? [trace.matchedRun] : trace.candidateRuns;
                const local = iri => decodeURIComponent(iri.split(':').pop());
                rows.push({
                    site: measurement.siteId, asset: measurement.assetId, utc: trace.asOf.slice(5, 16),
                    part: trace.component ? local(trace.component.id) : '—',
                    mes: trace.productionStatus, lots: runs.map(r => local(r.lot)).join(', ') || '—',
                    item: trace.item ? local(trace.item.id) : '—', erp: trace.inventoryStatus,
                    onHand: trace.balance?.onHand ?? '?', reserved: trace.balance?.reserved ?? '?',
                    available: trace.balance?.available ?? '?'
                });
                if (process.argv.includes('--details')) console.log(JSON.stringify(trace, null, 2));
                continue;
            }
            if (impactDemo) {
                const { status, candidateRuns, evidence } = report.impact;
                rows.push({
                    site: measurement.siteId, code: siteMapping.localCode, point: evidence.point, utc: measurement.capturedAt.slice(11, 16),
                    status, orders: candidateRuns.map(r => r.orderId + '/' + r.lotId).join(', ') || '—',
                    free: evidence.available ?? '?', service: evidence.lastCompleted ?? '—',
                    open: evidence.openOrders.join(', ') || '—'
                });
                if (process.argv.includes('--details')) console.log(JSON.stringify(report.impact, null, 2));
                continue;
            }
            rows.push({
                site: measurement.siteId, code: siteMapping.localCode, asset: measurement.assetId,
                capturedAt: measurement.capturedAt, bpfoHz: report.bpfoHz,
                lot: production.match?.lotId ?? production.status,
                available: inventory.available ?? inventory.status, service: lastService?.workOrder ?? null
            });
        }
        if (!diagnosisDemo) console.table(rows);
    });
}

compare().catch(error => { console.error(error.message); process.exitCode = 1; });
