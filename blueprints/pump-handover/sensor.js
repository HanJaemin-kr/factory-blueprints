'use strict';

function decodeFrame(topic, text, retained) {
    if (retained) throw new Error('Retained vibration frame');
    const match = /^plant\/line-1\/(pump-\d+)\/vibration$/.exec(topic);
    if (!match) throw new Error('Invalid vibration topic');
    const frame = JSON.parse(text);
    if (frame?.assetId !== match[1]) throw new Error('Asset ID does not match MQTT topic');
    const { assetId, capturedAt, rpm, sampleRate, unit, samples, simulated } = frame;
    const stamp = typeof capturedAt === 'string' &&
        /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.exec(capturedAt);
    if (!stamp || !Number.isFinite(Date.parse(capturedAt)) ||
        new Date(stamp[1]).toISOString().slice(0, 10) !== stamp[1]) {
        throw new Error('Expected a valid capture time with timezone');
    }
    if (unit !== 'g') throw new Error('Expected acceleration in g');
    if (typeof simulated !== 'boolean') throw new Error('Specify simulated as a boolean');
    if (!Number.isFinite(rpm) || rpm <= 0) throw new Error('Invalid shaft speed');
    // The example uses a 2–4 kHz band. Keep its upper edge below Nyquist.
    if (!Number.isInteger(sampleRate) || sampleRate <= 8000 || sampleRate > 65536) {
        throw new Error('Unsupported sample rate');
    }
    if (!Array.isArray(samples) || samples.length !== sampleRate || !samples.every(Number.isFinite)) {
        throw new Error('Expected one second of finite samples');
    }
    return { topic: assetId, capturedAt, rpm, sampleRate, simulated, payload: samples, inputSource: 'mqtt' };
}

module.exports = decodeFrame;
