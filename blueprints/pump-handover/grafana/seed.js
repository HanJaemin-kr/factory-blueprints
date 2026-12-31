'use strict';

// Feed deterministic synthetic frames through the actual flow without needing a broker.
const { once } = require('node:events');
const helper = require('node-red-node-test-helper');
const sample = require('../publish');
const flow = require('../flows.json');
const site = require('../site.json');
const db = require('../influx')();

async function seed() {
    let written = 0;
    helper.init(require.resolve('node-red'));
    helper.settings({ functionGlobalContext: {
        async storeReport(report, content) {
            if (await db.store(report, content)) written++;
            // The test sink also acknowledges an already stored frame.
            return true;
        }
    } });
    const sink = flow.find(n => n.type === 'debug');
    sink.type = 'helper';
    await new Promise(resolve => helper.startServer(resolve));
    try {
        await helper.load([
            require('@node-red/nodes/core/network/10-mqtt.js'),
            require('@node-red/nodes/core/common/20-inject.js'),
            require('@node-red/nodes/core/function/10-function.js'),
            require('node-red-contrib-vibration/nodes/vibration-diagnose.js')
        ], flow);
        const input = helper.getNode(flow.find(n => n.name === 'Validate sensor frame').id);
        for (const [asset, points] of Object.entries(site.points)) {
            for (const point of Object.keys(points)) {
                const base = sample(asset, 'baseline', point);
                const impact = sample(asset, 'impacts', point);
                const levels = [0, 0, 0.02, 0.08, 0.16, null, null, 0.3, 0.6, 1, 0.45, 0];
                for (const [i, level] of levels.entries()) {
                    if (level === null) continue;
                    const frame = {
                        ...base, eventId: ['demo11', asset, point, i].join('.'),
                        capturedAt: new Date(Date.UTC(2026, 4, 12, 9, i * 5)).toISOString(),
                        samples: base.samples.map((x, j) => x + level * (impact.samples[j] - x))
                    };
                    const pending = once(helper.getNode(sink.id), 'input', { signal: AbortSignal.timeout(6000) });
                    input.receive({ topic: site.topicPrefix + '/' + asset + '/vibration', payload: JSON.stringify(frame) });
                    const [{ payload }] = await pending;
                    if (payload.measurement.eventId !== frame.eventId) throw new Error('Unexpected event');
                }
            }
        }
        console.log('New synthetic reports:', written);
    } finally {
        await helper.unload();
        await new Promise(resolve => helper.stopServer(resolve));
    }
}

seed().catch(error => { console.error(error.message); process.exitCode = 1; });
