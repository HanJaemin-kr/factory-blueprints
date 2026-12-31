'use strict';

function buildHandover(msg, context, acceptDelivery) {
    if (acceptDelivery && msg.measurement.idOrigin === 'publisher') {
        const recent = context.get('recent') || [];
        if (!acceptDelivery(recent, msg.measurement, msg.deliveryContent)) return null;
        context.set('recent', recent);
    }
    delete msg.deliveryContent;
    const result = msg.payload;
    const bpfo = result.bearing?.BPFO;
    msg.payload = {
        measurement: msg.measurement,
        assetId: msg.topic,
        capturedAt: msg.capturedAt,
        bearing: msg.bearing,
        bearingSource: msg.bearingSource,
        inputSource: msg.inputSource || 'inject',
        simulated: msg.simulated,
        rpm: result.speed.rpm,
        bpfoHz: bpfo?.freq ?? null,
        bpfoRatio: bpfo?.ratio ?? null,
        findings: result.findings,
        warnings: result.warnings || [],
        production: msg.production,
        inventory: msg.inventory,
        maintenance: msg.maintenance,
        lastService: msg.lastService
    };
    return msg;
}

module.exports = buildHandover;
