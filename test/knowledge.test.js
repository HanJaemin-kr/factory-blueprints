'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const terms = require('../knowledge/core.json');
const { reference, requireUnit, describeMeasurement } = require('../knowledge/core');
const check = require('../knowledge/check');
const sample = require('../contracts/measurement.example.json');

test('two sites and two ID issuers cannot accidentally identify the same recording', async () => {
    const a = await check(sample, true);
    const b = await check({ ...sample, siteId: 'factory-02', lineId: 'cell-7' }, true);
    assert.notEqual(a.refs.asset, b.refs.asset);
    assert.notEqual(a.refs.event, b.refs.event);
    assert.notEqual(a.refs.event, reference(terms, 'event', { ...sample, idOrigin: 'receiver' }));
    const asset = (siteId, assetId) => reference(terms, 'asset', { siteId, assetId });
    assert.notEqual(asset('A:B', 'C'), asset('A', 'B:C'));
    assert.throws(() => reference(terms, 'point', { ...sample, measurementPointId: '' }), /reference/);
    assert.throws(() => reference(terms, 'constructor', sample), /identity/);
});

test('the replacement changes the installation but not the point or asset', async () => {
    const before = await check({ ...sample, receivedAt: '2026-05-15T00:00:00.000Z' }, true);
    const after = await check({ ...sample, capturedAt: '2026-05-13T09:00:00.000Z',
        receivedAt: '2026-05-15T00:00:00.000Z', eventId: 'after', componentId: 'Fit02' }, true);
    assert.equal(before.asOf, sample.capturedAt);
    assert.equal(before.refs.point, after.refs.point);
    assert.equal(before.refs.asset, after.refs.asset);
    assert.notEqual(before.refs.installation, after.refs.installation);
    assert.notEqual(before.refs.event, after.refs.event);
});

test('fixture validation rejects unknown points, wrong installations and raw aliases', async () => {
    for (const change of [{ componentId: 'Fit02' }, { assetId: 'P-101' }, { measurementPointId: 'motor-de-radial' },
        { siteId: 'factory-02' }, { lineId: 'line-2' }]) {
        await assert.rejects(check({ ...sample, ...change }, true));
    }
    assert.ok((await check({ ...sample, siteId: 'external' })).refs.asset.endsWith(':external:pump-01'));
});

test('corrections reference the earlier publisher event within the same site', async () => {
    const original = await check(sample);
    const corrected = await check({ ...sample, supersedesEventId: sample.eventId, eventId: 'new' });
    assert.equal(corrected.refs.supersedes, original.refs.event);
    assert.notEqual(corrected.refs.event, original.refs.event);
    await assert.rejects(check({ ...sample, supersedesEventId: sample.eventId }), /correction/);
});

test('calendar dates, sample duration and incompatible units fail closed', async () => {
    for (const patch of [{ capturedAt: '2026-02-30T00:00:00.000Z' }, { receivedAt: '2026-05-12T08:00:00' },
        { sampleCount: 16383 }, { accelerationUnit: 'mg' }]) {
        await assert.rejects(check({ ...sample, ...patch }));
    }
    for (const [field, unit] of [['measurement.rpm', 'Hz'], ['bpfoHz', 'rpm'],
        ['bearing.bpfo', 'Hz'], ['inventory.available', 'BOX'], ['measurement.accelerationUnit', 'kg']]) {
        assert.throws(() => requireUnit(terms, field, unit), /Expected/);
    }
    assert.throws(() => describeMeasurement(terms, { ...sample, rpm: NaN }), /speed/);
});

test('every term has bilingual labels and every identity uses required metadata', () => {
    const { required } = require('../contracts/measurement.schema.json');
    for (const section of [terms.identities, terms.times, terms.quantities]) {
        for (const term of Object.values(section)) assert.ok(term.en && term.ko);
    }
    for (const term of Object.values(terms.identities)) {
        assert.ok(term.key.length && term.key.every(k => required.includes(k)));
    }
});
