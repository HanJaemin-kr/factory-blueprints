'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const decode = require('../blueprints/pump-handover/sensor');
const flow = require('../blueprints/pump-handover/flows.json');
const sampleFrame = require('../blueprints/pump-handover/publish');
const topic = 'plant/line-1/pump-01/vibration';
const frame = sampleFrame('pump-01', 'impacts');
const text = JSON.stringify(frame);

test('imported MQTT input stays disconnected until requested and embeds the decoder', () => {
    assert.equal(flow.find(n => n.type === 'mqtt-broker').autoConnect, false);
    assert.ok(flow.find(n => n.name === 'Validate sensor frame').func.startsWith(decode.toString()));
});

test('only validated measurements are forwarded, preserving every sample', () => {
    const msg = decode(topic, JSON.stringify({ ...frame, simulated: false, bearing: { bpfo: 999 } }));
    assert.equal(msg.simulated, false);
    assert.equal(msg.topic, frame.assetId);
    assert.deepEqual(msg.payload, frame.samples);
    assert.equal(msg.bearing, undefined);
});

test('reject stale replay, corrupt JSON and mismatched identity', () => {
    assert.throws(() => decode(topic, text, true), /Retained/);
    assert.throws(() => decode(topic, '{'), SyntaxError);
    assert.throws(() => decode('plant/line-2/pump-01/vibration', text), /topic/);
    assert.throws(() => decode('plant/line-1/pump-02/vibration', text), /Asset ID/);
});

test('reject ambiguous time, unsupported units, invalid rates and incomplete samples', () => {
    for (const changes of [
        { capturedAt: '2026-05-12T08:00:00' }, { capturedAt: '2026-02-30T08:00:00Z' },
        { unit: 'mg' }, { rpm: 0 }, { sampleRate: 8000 }, { simulated: 'false' },
        { samples: frame.samples.slice(1) }, { samples: [null, ...frame.samples.slice(1)] }
    ]) {
        assert.throws(() => decode(topic, JSON.stringify({ ...frame, ...changes })));
    }
});
