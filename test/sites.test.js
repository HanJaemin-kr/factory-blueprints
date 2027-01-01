'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { profiles, mapInput, adaptWest, validateProfiles } = require('../blueprints/pump-handover/sites');
const west = require('../blueprints/pump-handover/factory-02.json');
const productionAt = require('../blueprints/pump-handover/mes');
const decode = require('../blueprints/pump-handover/sensor');
const sites = profiles.map(p => p.site);

test('identical asset IDs do not share an AAS shell across sites', () => {
    const a = mapInput(sites, 'factory-01', 'pump-01');
    const b = mapInput(sites, 'factory-02', 'pump-01');
    assert.notEqual(a.aasId, b.aasId);
    assert.throws(() => mapInput(sites, 'factory-01', 'B-P07'), /asset code/);
    assert.throws(() => mapInput(sites, 'factory-02', 'P-101'), /asset code/);
    assert.throws(() => mapInput(sites, 'unknown', 'pump-01'), /site/);
    assert.throws(() => mapInput(sites, 'factory-02', 'constructor'), /asset code/);
});

test('local minutes are mapped before comparing with UTC lot boundaries', () => {
    const { mes } = adaptWest(west);
    const lookup = capturedAt => productionAt(mes, {
        siteId: 'factory-02', lineId: 'cell-7', assetId: 'pump-01', capturedAt
    });
    assert.equal(lookup('2026-05-12T08:29:59.999Z').match.lotId, 'WEST-01');
    assert.equal(lookup('2026-05-12T17:30:00+09:00').match.lotId, 'WEST-02');
    assert.equal(lookup('2026-05-12T05:00:00-05:00').status, 'outside-coverage');
    assert.throws(() => adaptWest({ ...west, start: '2026-02-30 02:30' }), /timestamp/);
    assert.throws(() => adaptWest({ ...west, start: '2026-05-12T02:30:00Z' }), /minute/);
});

test('conflicting mappings fail before bundling the flow', () => {
    for (const change of [
        p => { p.site.topicPrefix = sites[0].topicPrefix; },
        p => { p.site.aasIds['pump-01'] = 'pump-01'; },
        p => { p.site.codes['B-P07'] = 'missing'; },
        p => { p.site.codes['pump-01'] = 'pump-01'; },
        p => { p.cmms.siteId = 'factory-01'; },
        p => { p.erp.siteId = 'factory-01'; },
        p => { p.mes.lineId = 'line-1'; }
    ]) {
        const copy = structuredClone(profiles);
        change(copy[1]);
        assert.throws(() => validateProfiles(copy));
    }
});

test('a payload cannot override the site selected by the MQTT prefix', () => {
    const text = JSON.stringify({ assetId: 'pump-01', siteId: 'factory-01' });
    assert.throws(() => decode('west/cell-7/pump-01/vibration', text, false, 'west/cell-7', 'factory-02'), /Site ID/);
});
