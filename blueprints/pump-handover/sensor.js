'use strict';

// One MQTT publication carries one second of evenly spaced, single-axis samples.
function decodeFrame(topic, text, retained, prefix = 'plant/line-1', siteId = 'factory-01') {
    if (retained) throw new Error('Retained vibration frame');
    const parts = topic.split('/');
    const localId = parts.at(-2);
    if (parts.slice(0, -2).join('/') !== prefix || parts.at(-1) !== 'vibration' ||
        !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(localId)) throw new Error('Invalid vibration topic');
    const frame = JSON.parse(text);
    if (frame?.assetId !== localId) throw new Error('Asset ID does not match MQTT topic');
    if (frame.siteId !== undefined && frame.siteId !== siteId) throw new Error('Site ID does not match MQTT topic');
    const { schemaVersion, eventId, supersedesEventId } = frame;
    const validId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value);
    const legacy = schemaVersion === undefined && eventId === undefined && supersedesEventId === undefined;
    if (!legacy && (schemaVersion !== '1.0' || !validId(eventId))) {
        throw new Error('Expected schemaVersion 1.0 and a publisher eventId');
    }
    if (supersedesEventId !== undefined && (!validId(supersedesEventId) || supersedesEventId === eventId)) {
        throw new Error('Invalid correction reference');
    }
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
    const msg = { measurementPointId: frame.measurementPointId, topic: assetId, capturedAt, rpm, sampleRate, simulated, payload: samples, inputSource: 'mqtt' };
    if (!legacy) {
        msg.eventId = eventId;
        msg.supersedesEventId = supersedesEventId;
        msg.deliveryContent = JSON.stringify([
            topic, new Date(capturedAt).toISOString(), rpm, sampleRate, unit, simulated, supersedesEventId, samples
        ]);
    }
    return msg;
}

module.exports = decodeFrame;
