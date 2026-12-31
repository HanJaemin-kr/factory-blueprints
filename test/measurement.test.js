'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Ajv = require('ajv');
const validate = new Ajv().compile(require('../contracts/measurement.schema.json'));
const { measurement, acceptDelivery } = require('../blueprints/pump-handover/measurement');
const sampleFrame = require('../blueprints/pump-handover/publish');
const decode = require('../blueprints/pump-handover/sensor');
const site = require('../blueprints/pump-handover/site.json');
const { syncFlow } = require('../blueprints/pump-handover/sync-flow');
const flow = require('../blueprints/pump-handover/flows.json');
const frame = sampleFrame('pump-01', 'impacts');
const received = '2026-05-14T00:00:00.000Z';

function input(changes = {}) {
    return decode('plant/line-1/pump-01/vibration', JSON.stringify({ ...frame, ...changes }));
}

test('all generated Function nodes match their editable sources', () => {
    assert.deepEqual(syncFlow(structuredClone(flow)), flow);
});

test('event metadata validates, records two clocks and normalizes offsets', () => {
    const m = measurement(input({ capturedAt: '2026-05-12T17:00:00+09:00' }), site, 'Fit01', received);
    assert.ok(validate(require('../contracts/measurement.example.json')));
    assert.ok(validate(m), JSON.stringify(validate.errors));
    assert.equal(m.capturedAt, '2026-05-12T08:00:00.000Z');
    assert.equal(m.receivedAt, received);
    assert.equal(m.idOrigin, 'publisher');
    assert.equal(m.componentId, 'Fit01');
    assert.equal(m.sampleCount, 16384);
    for (const change of [{ schemaVersion: '2' }, { componentId: '' }, { accelerationUnit: 'mg' },
        { sampleRateHz: 1 }, { siteId: null }, { receivedAt: 'today' }, { samples: [] }]) {
        assert.equal(validate({ ...m, ...change }), false);
    }
});

test('retries collapse, changed content conflicts and a correction uses its own ID', () => {
    const cache = [];
    function deliver(changes) {
        const msg = input(changes);
        const event = measurement(msg, site, 'Fit01', received);
        assert.ok(validate(event));
        return acceptDelivery(cache, event, msg.deliveryContent);
    }
    assert.equal(deliver(), true);
    assert.equal(deliver(), false);
    assert.equal(deliver({ capturedAt: '2026-05-12T17:00:00+09:00' }), false);
    assert.throws(() => deliver({ rpm: 1600 }), /Conflicting/);
    assert.throws(() => deliver({ samples: [0.2, ...frame.samples.slice(1)] }), /Conflicting/);
    assert.equal(deliver({ eventId: 'correction-1', rpm: 1600, supersedesEventId: frame.eventId }), true);
    assert.equal(cache.length, 2);
});

test('site-scoped identity and bounded replay history', () => {
    const cache = [];
    const m = measurement(input(), site, 'Fit01', received);
    assert.ok(acceptDelivery(cache, m, 'a'));
    assert.ok(acceptDelivery(cache, { ...m, siteId: 'other' }, 'b'));
    for (let i = 0; i < 32; i++) assert.ok(acceptDelivery(cache, { ...m, eventId: String(i) }, 'c'));
    assert.equal(cache.length, 32);
    assert.ok(acceptDelivery(cache, m, 'a'));
});

test('legacy packets use a receiver ID and cannot impersonate versioned events', () => {
    const msg = input({ schemaVersion: undefined, eventId: undefined });
    const m = measurement({ ...msg, _msgid: 'abc' }, site, 'Fit01', received);
    assert.ok(validate(m));
    assert.equal(m.idOrigin, 'receiver');
    assert.equal(m.eventId, 'abc');
    for (const change of [{ schemaVersion: '2.0' }, { eventId: undefined }, { eventId: '' },
        { eventId: 'bad id' }, { supersedesEventId: frame.eventId }, { schemaVersion: undefined }]) {
        assert.throws(() => input(change));
    }
});

test('point mapping rejects missing, unknown and cross-asset motor points', () => {
    const { resolvePoint } = require('../blueprints/pump-handover/measurement');
    const de = 'motor-de-radial';
    for (const point of [undefined, null, 'DE', 'pump-bearing-radial', 'constructor']) {
        assert.throws(() => resolvePoint(site, 'motor-01', point), /point/);
    }
    assert.throws(() => resolvePoint(site, 'pump-01', de), /point/);
    assert.equal(resolvePoint(site, 'motor-01', de).position, 'DE');
    assert.equal(resolvePoint(site, 'pump-01').id, 'pump-bearing-radial');
});
