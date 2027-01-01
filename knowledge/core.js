'use strict';

// The same functions run in Node.js and the importable Node-RED flow.
function reference(terms, kind, fields) {
    if (!Object.hasOwn(terms.identities, kind)) throw new Error('Unknown identity: ' + kind);
    const parts = terms.identities[kind].key.map(key => {
        const value = fields[key];
        if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value)) {
            throw new Error('Missing or invalid reference field: ' + key);
        }
        return encodeURIComponent(value);
    });
    return terms.namespace + kind + ':' + parts.join(':');
}

function requireUnit(terms, field, unit) {
    if (!Object.hasOwn(terms.quantities, field)) throw new Error('Unknown quantity: ' + field);
    const expected = terms.quantities[field].unit;
    if (unit !== expected) throw new Error('Expected ' + expected + ' for ' + field);
}

// This complements the v1 measurement schema with cross-field checks.
function describeMeasurement(terms, m) {
    if (m.schemaVersion !== '1.0' || m.eventType !== 'measurement.vibration') {
        throw new Error('Unsupported measurement contract');
    }
    for (const clock of ['capturedAt', 'receivedAt']) {
        const ms = Date.parse(m[clock]);
        if (!Number.isFinite(ms) || new Date(ms).toISOString() !== m[clock]) {
            throw new Error('Expected a valid UTC instant: ' + clock);
        }
    }
    requireUnit(terms, 'measurement.accelerationUnit', m.accelerationUnit);
    if (!Number.isSafeInteger(m.sampleRateHz) || m.sampleRateHz <= 0 || m.sampleCount !== m.sampleRateHz) {
        throw new Error('Expected one second of samples');
    }
    if (!Number.isFinite(m.rpm) || m.rpm <= 0) throw new Error('Expected positive shaft speed');
    if (!['receiver', 'publisher'].includes(m.idOrigin)) throw new Error('Unknown event origin');
    const refs = {};
    for (const kind of Object.keys(terms.identities)) refs[kind] = reference(terms, kind, m);
    if (m.supersedesEventId !== undefined) {
        if (m.idOrigin !== 'publisher' || m.supersedesEventId === m.eventId) {
            throw new Error('Invalid correction reference');
        }
        refs.supersedes = reference(terms, 'event', { ...m, eventId: m.supersedesEventId });
    }
    return { version: terms.version, asOf: m.capturedAt, refs };
}

module.exports = { reference, requireUnit, describeMeasurement };
