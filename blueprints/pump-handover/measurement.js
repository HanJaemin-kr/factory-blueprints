'use strict';

// Metadata travels with the report. Raw arrays stay on the analysis path.
function measurement(msg, site, installation, receivedAt) {
    const mqtt = msg.inputSource === 'mqtt';
    const publisherId = mqtt && msg.eventId;
    const id = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
    const event = {
        schemaVersion: '1.0',
        eventType: 'measurement.vibration',
        eventId: publisherId || msg._msgid,
        idOrigin: publisherId ? 'publisher' : 'receiver',
        siteId: site.siteId,
        lineId: site.lineId,
        assetId: msg.topic,
        componentId: installation,
        measurementPointId: site.measurementPointId,
        capturedAt: new Date(msg.capturedAt).toISOString(),
        receivedAt,
        inputSource: mqtt ? 'mqtt' : 'inject',
        simulated: mqtt ? msg.simulated : true,
        sampleRateHz: mqtt ? msg.sampleRate : 16384,
        sampleCount: mqtt ? msg.payload.length : 16384,
        accelerationUnit: 'g',
        rpm: msg.rpm
    };
    if (publisherId && msg.supersedesEventId) event.supersedesEventId = msg.supersedesEventId;
    for (const [key, value] of Object.entries(event)) {
        if (key.endsWith('Id') && (typeof value !== 'string' || !id.test(value))) {
            throw new Error('Invalid measurement identifier: ' + key);
        }
    }
    if (!Number.isFinite(event.rpm) || event.rpm <= 0) throw new Error('Invalid shaft speed');
    return event;
}

// Commit only successful analyses, synchronously at the final report node.
// Compare normalized input rather than derived results or delivery timestamps.
function acceptDelivery(recent, event, content) {
    if (event.idOrigin !== 'publisher') return true;
    const key = JSON.stringify([event.siteId, event.eventId]);
    const previous = recent.find(entry => entry.key === key);
    if (previous) {
        if (previous.content !== content) throw new Error('Conflicting MQTT event ID: ' + event.eventId);
        return false;
    }
    recent.push({ key, content });
    if (recent.length > 32) recent.shift();
    return true;
}

module.exports = { measurement, acceptDelivery };
