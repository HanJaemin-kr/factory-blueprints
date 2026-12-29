'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const helper = require('node-red-node-test-helper');
const nodes = [
    require('@node-red/nodes/core/common/20-inject.js'),
    require('@node-red/nodes/core/function/10-function.js'),
    require('node-red-contrib-vibration/nodes/vibration-diagnose.js')
];

helper.init(require.resolve('node-red'));

test('pump handover', { timeout: 12000 }, async t => {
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

    async function run(scenario) {
        const inject = flow.find(n => n.type === 'inject' && n.payload === scenario);
        assert.ok(inject, 'missing scenario: ' + scenario);
        const pending = once(helper.getNode(output.id), 'input', { signal: AbortSignal.timeout(4000) });
        helper.getNode(inject.id).receive({});
        const [msg] = await pending;
        return msg.payload;
    }

    await t.test('baseline has no outer-race finding', async () => {
        const report = await run('baseline');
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
        assert.equal(report.lastService.workOrder, 'WO-102');
        assert.equal(report.lastService.assetId, report.assetId);
        assert.ok(Date.parse(report.lastService.at) <= Date.parse(report.capturedAt));
    });
});
