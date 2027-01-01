'use strict';

const { randomUUID } = require('node:crypto');
const { profiles, mapInput } = require('./sites');
const sites = profiles.map(p => p.site);
const mqtt = require('mqtt');
const { resolvePoint } = require('./measurement');

function sampleFrame(code, scenario, measurementPointId, siteId = 'factory-01') {
    const { site, assetId } = mapInput(sites, siteId, code);
    const { position } = resolvePoint(site, assetId, measurementPointId);
    if (!['baseline', 'impacts'].includes(scenario)) {
        throw new Error('Usage: node publish.js [asset] [baseline|impacts] [measurementPointId] [siteId]');
    }
    const rpm = assetId === 'pump-02' ? 1200 : 1500;
    const sampleRate = 16384;
    // Independent test input. Keep the event frequency fixed when changing the AAS.
    const impactHz = assetId === 'pump-02' ? 72 : (position === 'NDE' || siteId === 'factory-02') ? 100 : 90;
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
    const capturedAt = siteId === 'factory-02' ? '2026-05-12T03:00:00-05:00' :
        code === 'P-101' ? '2026-05-12T17:00:00+09:00' : '2026-05-12T08:00:00Z';
    return { schemaVersion: '1.0', eventId: randomUUID(), siteId, assetId: code, measurementPointId,
        capturedAt, rpm, sampleRate, unit: 'g', simulated: true, samples };
}

async function publish(assetId = 'pump-01', scenario = 'impacts', measurementPointId, siteId = 'factory-01') {
    const { site } = mapInput(sites, siteId, assetId);
    const frame = sampleFrame(assetId, scenario, measurementPointId, siteId);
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
