'use strict';

const { randomUUID } = require('node:crypto');
const site = require('./site.json');
const mqtt = require('mqtt');

function sampleFrame(assetId, scenario) {
    if (!['pump-01', 'pump-02'].includes(assetId) || !['baseline', 'impacts'].includes(scenario)) {
        throw new Error('Usage: node publish.js [pump-01|pump-02] [baseline|impacts]');
    }
    const rpm = assetId === 'pump-01' ? 1500 : 1200;
    const sampleRate = 16384;
    // Independent test input. Keep the event frequency fixed when changing the AAS.
    const impactHz = assetId === 'pump-01' ? 90 : 72;
    let seed = 42;
    const samples = Array.from({ length: sampleRate }, (_, i) => {
        seed = (1664525 * seed + 1013904223) >>> 0;
        const t = i / sampleRate;
        const noise = 0.01 * (seed / 4294967296 - 0.5);
        const rotation = 0.004 * Math.sin(2 * Math.PI * rpm / 60 * t);
        const age = t - Math.floor(t * impactHz) / impactHz;
        const ring = 0.25 * Math.exp(-900 * age) * Math.sin(2 * Math.PI * 3000 * age);
        return Number((rotation + noise + (scenario === 'impacts' ? ring : 0)).toFixed(7));
    });
    return { schemaVersion: '1.0', eventId: randomUUID(), assetId, capturedAt: '2026-05-12T08:00:00Z', rpm, sampleRate, unit: 'g', simulated: true, samples };
}

async function publish(assetId = 'pump-01', scenario = 'impacts') {
    const frame = sampleFrame(assetId, scenario);
    const topic = site.topicPrefix + '/' + assetId + '/vibration';
    const client = await mqtt.connectAsync('mqtt://127.0.0.1:11883', { reconnectPeriod: 0, connectTimeout: 3000 });
    try {
        await client.publishAsync(topic, JSON.stringify(frame), { qos: 1, retain: false });
        console.log('Published', scenario, 'to', topic, frame.eventId);
    } finally {
        await client.endAsync();
    }
}

if (require.main === module) {
    publish(...process.argv.slice(2)).catch(err => {
        console.error(err.message);
        process.exitCode = 1;
    });
}

module.exports = sampleFrame;
