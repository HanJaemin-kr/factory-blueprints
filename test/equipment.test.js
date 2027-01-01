'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { compile, equipmentAt, lookup } = require('../knowledge/equipment');
const { reference } = require('../knowledge/core');
const terms = require('../knowledge/core.json');
const { profiles } = require('../blueprints/pump-handover/sites');
const bearing = require('../blueprints/pump-handover/bearing');
const aas = require('../blueprints/pump-handover/aas.json');
const example = fs.readFileSync(require.resolve('../knowledge/equipment/example.ttl'), 'utf8');
const rows = compile(example);
const at = '2026-05-12T08:00:00Z';
const pump = (time, site = 'factory-01', asset = 'pump-01') =>
    lookup(rows, site, asset, 'pump-bearing-radial', time);

test('each installation agrees with the configured asset, point, AAS interval and model', async () => {
    const checked = new Set();
    for (const { site } of profiles) {
        for (const [assetId, points] of Object.entries(site.points)) {
            const aasId = site.aasIds[assetId];
            const history = aas.submodels.find(s => s.id === 'urn:factory-blueprints:installations:' + aasId);
            for (const [measurementPointId, position] of Object.entries(points)) {
                for (const fit of history.submodelElements) {
                    const fields = Object.fromEntries(fit.value.map(p =>
                        [p.semanticId.keys[0].value.split(':').pop(), p.value]));
                    if ((fields.positionCode ?? null) !== position) continue;
                    const record = lookup(rows, site.siteId, assetId, measurementPointId, fields.installedAt);
                    const match = await bearing(aas, aasId, fields.installedAt, position);
                    assert.equal(record.status, 'matched');
                    assert.equal(record.installation, reference(terms, 'installation', {
                        siteId: site.siteId, assetId, componentId: match.installationId
                    }));
                    assert.equal(record.specification, match.specificationId);
                    assert.equal(record.installedAt, new Date(fields.installedAt).toISOString());
                    assert.equal(record.removedAt, fields.removedAt ? new Date(fields.removedAt).toISOString() : null);
                    checked.add(record.installation);
                }
            }
        }
    }
    assert.equal(checked.size, 6);
    assert.ok(rows.every(r => checked.has(r.installation)));
});

test('replacement changes part and installation at the boundary without moving the point', () => {
    const before = pump('2026-05-13T08:59:59.999Z');
    const after = pump('2026-05-13T18:00:00+09:00');
    assert.equal(before.position, after.position);
    assert.equal(before.point, after.point);
    assert.notEqual(before.part, after.part);
    assert.notEqual(before.installation, after.installation);
    assert.equal(before.removedAt, after.installedAt);
    assert.equal(after.removedAt, null);
});

test('shared specifications and reused local codes do not merge physical parts', () => {
    const a = pump(at);
    const b = pump(at, 'factory-01', 'pump-02');
    const west = pump(at, 'factory-02');
    const drive = lookup(rows, 'factory-01', 'motor-01', 'motor-de-radial', at);
    const other = lookup(rows, 'factory-01', 'motor-01', 'motor-nde-radial', at);
    assert.equal(a.specification, b.specification);
    assert.equal(a.specification, drive.specification);
    assert.equal(new Set([a, b, west, drive, other].map(x => x.part)).size, 5);
    assert.notEqual(drive.position, other.position);
    assert.equal(drive.asset, other.asset);
});

test('no valid interval or wrong point produces no fabricated part identity', () => {
    assert.deepEqual(pump('2026-04-01T00:00:00Z'), { status: 'unmapped' });
    assert.deepEqual(lookup(rows, 'factory-01', 'motor-01', 'pump-bearing-radial', at), { status: 'unmapped' });
    assert.throws(() => pump('2026-02-30T00:00:00Z'), /timestamp/);
});

test('conflicts with the report suppress the part attribution', () => {
    const refs = pump(at);
    const semantics = { refs, asOf: new Date(at).toISOString() };
    assert.deepEqual(equipmentAt(rows, semantics, 'wrong-spec'), { status: 'conflict' });
    refs.installation = 'wrong-fit';
    assert.deepEqual(equipmentAt(rows, semantics, refs.specification), { status: 'conflict' });
});

test('broken links, overlap, incorrect types and cross-site joins fail compilation', () => {
    for (const [from, to, reason] of [
        ['spec:A a eq:Specification', 'spec:A a eq:Pump', /Specification/],
        ['eq:component part:factory-01:BR-001', 'eq:component part:factory-01:absent', /Component/],
        ['eq:component part:factory-01:BR-001', 'eq:component part:factory-02:BR-001', /scope/],
        ['eq:component part:factory-01:BR-002', 'eq:component part:factory-01:BR-001', /Overlapping/],
        ['eq:removedAt "2026-05-13T09', 'eq:removedAt "2026-05-13T10', /Overlapping/],
        ['eq:removedAt "2026-05-13T09', 'eq:removedAt "2026-04-01T09', /interval/],
        ['^^xsd:dateTime', '^^xsd:string', /dateTime/]
    ]) assert.throws(() => compile(example.replace(from, to)), reason);
});
