'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const Ajv = require('ajv');
const validateEvent = new Ajv().compile(require('../contracts/measurement.schema.json'));
const helper = require('node-red-node-test-helper');
const nodes = [
    require('@node-red/nodes/core/network/10-mqtt.js'),
    require('@node-red/nodes/core/common/20-inject.js'),
    require('@node-red/nodes/core/function/10-function.js'),
    require('node-red-contrib-vibration/nodes/vibration-diagnose.js')
];

helper.init(require.resolve('node-red'));

test('pump handover', { timeout: 12000 }, async t => {
    const globals = {};
    if (process.env.BLUEPRINT_INFLUX_URL) {
        globals.storeReport = require('../blueprints/pump-handover/influx')().store;
    }
    if (process.env.BASYX_URL) {
        const createReader = require('../blueprints/pump-handover/basyx');
        globals.readBasyx = createReader(process.env.BASYX_URL);
    }
    helper.settings({ functionGlobalContext: globals });
    const flow = require('../blueprints/pump-handover/flows.json');
    const output = flow.find(n => n.type === 'debug');
    assert.ok(output, 'the example must expose its report in Debug');
    output.type = 'helper';
    await new Promise(resolve => helper.startServer(resolve));
    t.after(async () => {
        await helper.unload();
        await new Promise(resolve => helper.stopServer(resolve));
    });
    await helper.load(nodes, flow);

    async function run(scenario, assetId = 'pump-01', point) {
        const inject = flow.find(n => n.type === 'inject' && n.payload === scenario && n.topic === assetId &&
            n.props.find(p => p.p === 'measurementPointId')?.v === point);
        assert.ok(inject, 'missing scenario: ' + scenario);
        const pending = once(helper.getNode(output.id), 'input', { signal: AbortSignal.timeout(4000) });
        helper.getNode(inject.id).receive({});
        const [msg] = await pending;
        assert.equal(msg.payload.bearingSource, process.env.BASYX_URL ? 'basyx' : 'local');
        assert.ok(validateEvent(msg.payload.measurement), JSON.stringify(validateEvent.errors));
        return msg.payload;
    }

    await t.test('two site codes and offsets resolve independently through Inject and MQTT', async () => {
        const eventId = require('node:crypto').randomUUID();
        const validate = helper.getNode(flow.find(n => n.name === 'Validate sensor frame').id);
        for (const [site, code, prefix, hz, lot, stock, service] of [
            ['factory-01', 'P-101', 'plant/line-1', 90, 'LOT-A', 3, 'WO-102'],
            ['factory-02', 'B-P07', 'west/cell-7', 100, 'WEST-01', 4, 'MT-91']
        ]) {
            const inject = await run('impacts', code);
            const frame = require('../blueprints/pump-handover/publish')(code, 'impacts', undefined, site);
            frame.eventId = eventId;
            const pending = once(helper.getNode(output.id), 'input', { signal: AbortSignal.timeout(4000) });
            validate.receive({ topic: prefix + '/' + code + '/vibration', payload: JSON.stringify(frame) });
            const [{ payload }] = await pending;
            assert.equal(payload.measurement.eventId, eventId);
            for (const report of [inject, payload]) {
                assert.ok(validateEvent(report.measurement));
                assert.equal(report.measurement.siteId, site);
                assert.equal(report.semantics.asOf, report.measurement.capturedAt);
                assert.equal(report.equipment.status, 'matched');
                assert.equal(report.equipment.installation, report.semantics.refs.installation);
                assert.equal(report.equipment.part, 'urn:factory-blueprints:ref:part:' + site + ':BR-001');
                assert.equal(report.impact.evidence.part, report.equipment.part);
                const mode = report.failureModes.find(m => m.code === 'outer-race');
                assert.equal(mode.status, 'candidate');
                assert.equal(mode.target, report.equipment.part);
                const dx = report.diagnosis;
                assert.equal(dx.observation.id, report.semantics.refs.event);
                assert.equal(dx.observation.point, report.semantics.refs.point);
                const evidence = dx.evidence.find(e => e.findingIndex === mode.findingIndex);
                assert.equal(evidence.metrics.freq, hz);
                assert.equal(evidence.text, report.findings[mode.findingIndex].evidence);
                assert.equal(dx.hypotheses.find(h => h.supportedBy === evidence.id).target, mode.target);
                assert.equal(report.findings[mode.findingIndex].fault, mode.code);
                assert.ok(report.impact.unknowns.includes('equipment-failure'));
                assert.equal(report.semantics.refs.asset, 'urn:factory-blueprints:ref:asset:' + site + ':pump-01');
                assert.ok(report.semantics.refs.event.endsWith(':' + report.measurement.eventId));
                assert.equal(report.siteMapping.localCode, code);
                assert.equal(report.measurement.assetId, 'pump-01');
                assert.equal(report.measurement.capturedAt, '2026-05-12T08:00:00.000Z');
                assert.equal(report.bpfoHz, hz);
                assert.equal(report.aasMapping.installedAt.idShort, site === 'factory-02' ? 'MountedOn' : 'InstalledAt');
                assert.equal(report.aasMapping.installedAt.semanticId, 'urn:factory-blueprints:equipment:installedAt');
                assert.equal(report.aasMapping.bpfoOrder.unit, '1');
                assert.ok(report.findings.some(f => f.fault === 'outer-race'));
                assert.equal(report.impact.status, 'review');
                assert.equal(report.impact.evidence.siteId, site);
                assert.equal(report.impact.evidence.eventId, report.measurement.eventId);
                assert.equal(report.impact.candidateRuns[0].lotId, lot);
                assert.equal(report.impact.evidence.available, stock);
                assert.equal(report.impact.evidence.lastCompleted, service);
                assert.equal(report.production.match.lotId, lot);
                const context = report.productionTrace;
                assert.equal(context.observation, report.semantics.refs.event);
                assert.equal(context.matchedRun.usesAsset, report.semantics.refs.asset);
                assert.ok(context.matchedRun.lot.endsWith(':' + site + ':' + report.measurement.lineId + ':' + lot));
                assert.equal(context.component.id, report.equipment.part);
                assert.equal(context.item.specification, context.component.specification);
                assert.equal(context.balance.available, stock);
                assert.equal(context.balance.item, context.item.id);
                assert.equal(report.inventory.available, stock);
                assert.equal(report.lastService.workOrder, service);
            }
        }
    });

    await t.test('baseline has no outer-race finding', async () => {
        const report = await run('baseline');
        assert.equal(report.impact.status, 'no-finding');
        assert.equal(report.failureModes.length, 0);
        assert.equal(report.diagnosis.status, 'no-finding');
        assert.equal(report.diagnosis.hypotheses.length, 0);
        assert.equal(report.impact.candidateRuns.length, 0);
        assert.equal(report.inputSource, 'inject');
        assert.equal(report.assetId, 'pump-01');
        assert.deepEqual(report.findings, []);
    });
    await t.test('repeated impacts produce a finding at the expected bearing frequency', async () => {
        const report = await run('impacts');
        assert.ok(report.findings.some(f => f.fault === 'outer-race'));
        assert.equal(report.bpfoHz, 90);
        assert.equal(report.rpm, 1500);
        assert.ok(report.bpfoRatio > 3);
    });
    await t.test('the report uses only maintenance available for this pump at capture time', async () => {
        const report = await run('impacts');
        assert.equal(report.inventory.specificationId, report.bearing.specificationId);
        assert.equal(report.inventory.itemId, 'BRG-A');
        assert.equal(report.inventory.available, 3);
        assert.equal(report.production.match.orderId, 'PO-501');
        assert.equal(report.production.match.lotId, 'LOT-A');
        assert.equal(report.maintenance.source, 'sample-cmms');
        assert.equal(report.maintenance.openOrders[0].workOrder, 'WO-104');
        assert.equal(report.maintenance.openOrders[0].status, 'open');
        assert.equal(report.maintenance.cancelled[0].workOrder, 'WO-105');
        assert.equal(report.lastService.workOrder, 'WO-102');
        assert.equal(report.lastService.assetId, report.assetId);
        assert.ok(Date.parse(report.lastService.at) <= Date.parse(report.capturedAt));
    });
    await t.test('both pumps use the same bearing but different speeds and work orders', async () => {
        const first = await run('impacts');
        const second = await run('impacts', 'pump-02');
        assert.equal(second.assetId, 'pump-02');
        assert.equal(second.bearing.model, 'BearingA');
        assert.equal(second.bearing.bpfo, 3.6);
        assert.deepEqual(first.bearing, second.bearing);
        assert.equal(second.rpm, 1200);
        assert.equal(second.bpfoHz, 72);
        assert.ok(second.findings.some(f => f.fault === 'outer-race'));
        assert.equal(second.lastService.workOrder, 'WO-103');
        const baseline = await run('baseline', 'pump-02');
        assert.deepEqual(baseline.findings, []);
        assert.equal(baseline.bpfoHz, 72);
        assert.deepEqual(baseline.lastService, second.lastService);
    });
    await t.test('a capture at replacement uses the new order and work order together', async () => {
        const lookup = flow.find(n => n.name === 'Resolve bearing from AAS');
        const pending = once(helper.getNode(output.id), 'input', { signal: AbortSignal.timeout(4000) });
        helper.getNode(lookup.id).receive({
            topic: 'pump-01', capturedAt: '2026-05-13T09:00:00Z', rpm: 1500, payload: 'impacts'
        });
        const [{ payload }] = await pending;
        assert.equal(payload.measurement.componentId, 'Fit02');
        const trace = payload.maintenanceTrace;
        const action = trace.actions.find(a => a.fulfills.endsWith(':WO-104'));
        assert.equal(action.installedPart, payload.equipment.part);
        assert.equal(payload.productionTrace.component.installedBy, action.id);
        assert.equal(payload.productionTrace.matchedRun, null);
        assert.ok(payload.productionTrace.item.id.endsWith(':factory-01:BRG-B'));
        assert.equal(payload.productionTrace.balance.available, 3);
        assert.ok(action.removedPart.endsWith(':BR-001'));
        assert.equal(trace.reviews[0].target, action.removedPart);
        assert.equal(trace.reviews[0].id, action.records);
        assert.equal(payload.diagnosis.hypotheses[0].status, 'suspected');
        assert.notEqual(trace.reviews[0].reviews, payload.diagnosis.hypotheses[0].id);
        assert.ok(payload.equipment.part.endsWith(':BR-004'));
        assert.equal(payload.diagnosis.hypotheses[0].target, payload.equipment.part);
        assert.equal(payload.failureModes.find(m => m.code === 'outer-race').target, payload.equipment.part);
        assert.equal(payload.bearing.model, 'BearingB');
        assert.equal(payload.bpfoHz, 100);
        assert.equal(payload.inventory.itemId, 'BRG-B');
        assert.equal(payload.inventory.snapshotId, 'STOCK-02');
        assert.equal(payload.inventory.available, 3);
        assert.equal(payload.production.status, 'outside-coverage');
        assert.equal(payload.production.match, null);
        assert.equal(payload.maintenance.completed[0].completedAt, payload.lastService.at);
        assert.equal(payload.maintenance.openOrders.length, 0);
        assert.equal(payload.lastService.workOrder, 'WO-104');
        assert.ok(payload.findings.some(f => f.fault === 'outer-race'));
    });
    for (const [side, model, hz, order] of [['DE', 'BearingA', 90, 'WO-201'], ['NDE', 'BearingB', 100, 'WO-202']]) {
        await t.test('motor-01 ' + side + ' selects its own fitting, frequency and service', async () => {
            const point = 'motor-' + side.toLowerCase() + '-radial';
            const baseline = await run('baseline', 'motor-01', point);
            const impacts = await run('impacts', 'motor-01', point);
            const frame = require('../blueprints/pump-handover/publish')('motor-01', 'impacts', point);
            const pending = once(helper.getNode(output.id), 'input', { signal: AbortSignal.timeout(4000) });
            helper.getNode(flow.find(n => n.name === 'Validate sensor frame').id).receive({
                topic: 'plant/line-1/motor-01/vibration', payload: JSON.stringify(frame)
            });
            const [{ payload: sensor }] = await pending;
            for (const report of [baseline, impacts, sensor]) {
                assert.equal(report.measurement.measurementPointId, point);
                assert.equal(report.measurement.componentId, 'Fit' + side);
                assert.ok(report.equipment.position.endsWith(':' + side));
                assert.equal(report.equipment.specification, report.bearing.specificationId);
                assert.equal(report.bearing.model, model);
                assert.equal(report.rpm, 1500);
                assert.equal(report.bpfoHz, hz);
                assert.equal(report.aasMapping.positionCode.semanticId, 'urn:factory-blueprints:equipment:positionCode');
                assert.equal(report.aasMapping.installedAt.semanticId, 'urn:factory-blueprints:equipment:installedAt');
                assert.equal(report.aasMapping.bpfoOrder.unit, '1');
                assert.deepEqual(Array.from(report.maintenance.completed, o => o.workOrder), [order]);
                assert.equal(report.lastService.workOrder, order);
                assert.equal(report.inventory.itemId, side === 'DE' ? 'BRG-A' : 'BRG-B');
                assert.equal(report.inventory.available, side === 'DE' ? 3 : 0);
                assert.equal(report.production.match.lotId, 'LOT-A');
                assert.equal(report.lastService.point, point);
            }
            assert.deepEqual(baseline.findings, []);
            assert.equal(sensor.measurement.eventId, frame.eventId);
            for (const report of [impacts, sensor]) assert.ok(report.findings.some(f => f.fault === 'outer-race'));
        });
    }

    await t.test('the sensor path diagnoses incoming samples without running the simulator', async () => {
        const sampleFrame = require('../blueprints/pump-handover/publish');
        const validate = flow.find(n => n.name === 'Validate sensor frame');
        const frame = sampleFrame('pump-02', 'impacts');
        const pending = once(helper.getNode(output.id), 'input', { signal: AbortSignal.timeout(4000) });
        helper.getNode(validate.id).receive({
            topic: 'plant/line-1/pump-02/vibration',
            payload: JSON.stringify(frame)
        });
        const [{ payload }] = await pending;
        assert.equal(payload.inputSource, 'mqtt');
        assert.equal(payload.analyzerResult.event, payload.semantics.refs.event);
        assert.equal(payload.analyzerResult.point, payload.semantics.refs.point);
        assert.equal(payload.analyzerResult.metrics['BPFO.freq'].value, 72);
        assert.equal(payload.analyzerResult.metrics['BPFO.freq'].unit, 'Hz');
        assert.equal(payload.diagnosis.observation.id, payload.semantics.refs.event);
        assert.equal(payload.diagnosis.evidence.find(e => e.indicator === 'BPFO').metrics.freq, 72);
        assert.equal(payload.simulated, true);
        assert.equal(payload.bpfoHz, 72);
        assert.equal(payload.inventory.itemId, 'BRG-A');
        assert.equal(payload.inventory.reserved, 5);
        assert.equal(payload.production.match.orderId, 'PO-504');
        assert.equal(payload.production.match.lotId, 'LOT-E');
        assert.equal(payload.maintenance.openOrders[0].status, 'in-progress');
        assert.equal(payload.maintenance.openOrders[0].workOrder, 'WO-106');
        assert.equal(payload.lastService.workOrder, 'WO-103');
        assert.ok(payload.findings.some(f => f.fault === 'outer-race'));
    });
    // Keep the seeded dashboard hour untouched when writing to the shared demo bucket.
    if (!globals.storeReport) {
        await t.test('MES gaps and competing orders preserve the vibration report', async () => {
            const lookup = flow.find(n => n.name === 'Resolve bearing from AAS');
            for (const [time, status] of [['09:15', 'unmatched'], ['09:45', 'ambiguous']]) {
                const pending = once(helper.getNode(output.id), 'input', { signal: AbortSignal.timeout(4000) });
                helper.getNode(lookup.id).receive({
                    topic: 'pump-01', capturedAt: '2026-05-12T' + time + ':00Z', rpm: 1500, payload: 'impacts'
                });
                const [{ payload }] = await pending;
                assert.equal(payload.inventory.status, 'unavailable');
                assert.equal(payload.impact.status, status === 'ambiguous' ? 'ambiguous' : 'unresolved');
                assert.equal(payload.impact.candidateRuns.length, status === 'ambiguous' ? 2 : 0);
                assert.ok(payload.impact.unknowns.includes('mes.' + status));
                assert.equal(payload.production.status, status);
                assert.equal(payload.production.match, null);
                assert.equal(payload.lastService.workOrder, 'WO-102');
                assert.ok(payload.findings.some(f => f.fault === 'outer-race'));
            }
        });
    }
    await t.test('same-time scenarios remain distinct and MQTT deliveries count once', async () => {
        const first = await run('baseline');
        const other = await run('impacts');
        assert.notEqual(first.measurement.eventId, other.measurement.eventId);
        assert.equal(first.capturedAt, other.capturedAt);
        const input = helper.getNode(flow.find(n => n.name === 'Validate sensor frame').id);
        const frame = require('../blueprints/pump-handover/publish')('pump-01', 'impacts');
        const sink = helper.getNode(output.id);
        const reports = [];
        const collect = msg => reports.push(msg.payload);
        sink.on('input', collect);
        try {
            const pending = once(sink, 'input', { signal: AbortSignal.timeout(4000) });
            for (let i = 0; i < 3; i++) {
                input.receive({ topic: 'plant/line-1/pump-01/vibration', payload: JSON.stringify(frame) });
            }
            await pending;
            await new Promise(resolve => setTimeout(resolve, 200));
            assert.equal(reports.length, 1);
            assert.equal(reports[0].measurement.eventId, frame.eventId);
            assert.ok(validateEvent(reports[0].measurement));
        } finally {
            sink.off('input', collect);
        }
    });
});
