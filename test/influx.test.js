'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const createStore = require('../blueprints/pump-handover/influx');
const sample = require('../contracts/measurement.example.json');

test('incomplete storage configuration fails before connecting', () => {
    assert.throws(() => createStore({ BLUEPRINT_INFLUX_URL: 'http://localhost' }), /TOKEN/);
});

test('storage rejects missing input and unsupported timestamps before writing', async () => {
    const db = createStore({ BLUEPRINT_INFLUX_URL: 'http://localhost', BLUEPRINT_INFLUX_TOKEN: 'unused' });
    await assert.rejects(db.store({ measurement: { ...sample, capturedAt: 'invalid' } }), /range/);
    await assert.rejects(db.store({ measurement: { ...sample, idOrigin: 'publisher' } }), /frame/);
});

if (process.env.BLUEPRINT_INFLUX_URL) {
    test('stored identities survive a new client and preserve distinct captures and corrections', async () => {
        const siteId = randomUUID();
        const db = createStore();
        const report = {
            measurement: { ...sample, siteId, idOrigin: 'publisher', eventId: 'first' },
            bpfoHz: 90, bpfoRatio: null, findings: []
        };
        const { assetId } = report.measurement;
        const deliveries = Array.from({ length: 3 }, () => db.store(report, 'baseline'));
        assert.deepEqual(await Promise.all(deliveries), [true, false, false]);
        const fresh = createStore();
        assert.equal(await fresh.store(report, 'baseline'), false);
        await assert.rejects(fresh.store(report, 'different'), /Conflicting/);
        const other = { ...report, measurement: { ...report.measurement, eventId: 'second' } };
        const correction = { ...report, measurement: {
            ...report.measurement, eventId: 'revision', supersedesEventId: 'first'
        } };
        assert.ok(await fresh.store(other, 'impacts'));
        assert.ok(await fresh.store(correction, 'corrected'));
        assert.deepEqual(await fresh.recent(siteId, assetId), [other, correction, report]);
        assert.deepEqual(await fresh.recent(siteId, 'unknown'), []);
    });
}
