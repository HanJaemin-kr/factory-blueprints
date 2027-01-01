'use strict';

// Exercise the same offline flow as the editor. Scenario changes stay in this process.
const { once } = require('node:events');
const helper = require('node-red-node-test-helper');

async function withFlow(flow, run) {
    const output = flow.find(n => n.type === 'debug');
    output.type = 'helper';
    helper.init(require.resolve('node-red'));
    const saved = { BASYX_URL: process.env.BASYX_URL, BLUEPRINT_INFLUX_URL: process.env.BLUEPRINT_INFLUX_URL };
    for (const key of Object.keys(saved)) delete process.env[key];
    try {
        return await load(flow, output, run);
    } finally {
        for (const [key, value] of Object.entries(saved)) {
            if (value !== undefined) process.env[key] = value;
        }
    }
}

async function load(flow, output, run) {
    await new Promise(resolve => helper.startServer(resolve));
    try {
        await helper.load([
            require('@node-red/nodes/core/network/10-mqtt.js'),
            require('@node-red/nodes/core/common/20-inject.js'),
            require('@node-red/nodes/core/function/10-function.js'),
            require('node-red-contrib-vibration/nodes/vibration-diagnose.js')
        ], flow);
        return await run(output);
    } finally {
        await helper.unload();
        await new Promise(resolve => helper.stopServer(resolve));
    }
}

async function replayFrames(frames) {
    const flow = structuredClone(require('./flows.json'));
    const { profiles } = require('./sites');
    const sampleFrame = require('./publish');
    return withFlow(flow, async output => {
        const validate = helper.getNode(flow.find(n => n.name === 'Validate sensor frame').id);
        const reports = [];
        for (const { eventId, capturedAt, siteId = 'factory-01', asset = 'pump-01', scenario = 'impacts', point } of frames) {
            const frame = sampleFrame(asset, scenario, point, siteId);
            const { site } = profiles.find(p => p.site.siteId === siteId);
            const topic = site.topicPrefix + '/' + asset + '/vibration';
            const pending = once(helper.getNode(output.id), 'input', { signal: AbortSignal.timeout(5000) });
            validate.receive({ topic, payload: JSON.stringify({ ...frame, eventId, capturedAt }) });
            const [{ payload }] = await pending;
            reports.push(payload);
        }
        return reports;
    });
}

module.exports = { withFlow, replayFrames };
