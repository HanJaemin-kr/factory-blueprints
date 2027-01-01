'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { validate } = require('../knowledge/shacl');

const sample = fs.readFileSync(require.resolve('../knowledge/equipment/example.ttl'), 'utf8');
const eq = 'urn:factory-blueprints:equipment:';

test('bundled ontologies, equipment, AAS, measurement, ERP and unit examples conform', async () => {
    for (const options of [{}, { equipment: sample }]) {
        const result = await validate(options);
        assert.deepEqual(result.issues, []);
        assert.equal(result.conforms, true);
    }
});

test('missing site on a Pump, orphan positions and wrong component classes fail', async () => {
    const equipment = sample.replace('a eq:Pump ; eq:atSite site:factory-01', 'a eq:Pump')
        .replace(/^point:factory-01:pump-01:.*$/m, '')
        .replace('eq:component part:factory-01:BR-001', 'eq:component spec:A');
    const result = await validate({ equipment });
    assert.equal(result.conforms, false);
    for (const path of [eq + 'atSite', '^' + eq + 'observes', eq + 'component']) {
        assert.ok(result.issues.some(i => i.path === path), JSON.stringify(result.issues));
    }
});

test('a duplicate component, missing zone and a string timestamp report distinct constraints', async () => {
    const equipment = sample.replace('eq:component part:factory-01:BR-001',
        'eq:component part:factory-01:BR-001, part:factory-01:BR-004')
        .replace('2026-04-02T10:00:00Z', '2026-04-02T10:00:00')
        .replace('^^xsd:dateTime', '^^xsd:string');
    const { issues } = await validate({ equipment });
    for (const constraint of ['MaxCount', 'Pattern', 'Datatype']) {
        assert.ok(issues.some(i => i.constraint === constraint + 'ConstraintComponent'));
    }
});

test('incorrect units are detected in each source independently', async () => {
    const terms = structuredClone(require('../knowledge/core.json'));
    delete terms.quantities['measurement.rpm'];
    const measurement = { ...require('../contracts/measurement.example.json'), accelerationUnit: 'Hz' };
    const mapping = structuredClone(require('../knowledge/aas/mapping.json'));
    mapping.bpfoOrder.unit = 'Hz';
    const inventories = [structuredClone(require('../blueprints/pump-handover/erp.json'))];
    inventories[0].items[0].unit = 'box';
    inventories[0].snapshots[0].balances[0].unit = 'kg';
    const result = await validate({ examples: { terms, measurement, mapping, inventories } });
    const errors = result.issues.filter(i => i.path === 'urn:factory-blueprints:check:unit');
    for (const resource of ['quantity:measurement.rpm', 'ref:event:', 'bearing:A', 'ref:Item:', 'ref:Balance:']) {
        assert.ok(errors.some(i => i.focus.includes(resource)), resource);
    }
});

test('invalid bearing order and unknown measurement and ERP references fail', async () => {
    const aas = structuredClone(require('../blueprints/pump-handover/aas.json'));
    aas.submodels.find(s => s.idShort === 'BearingA').submodelElements[0].value = '0';
    const measurement = { ...require('../contracts/measurement.example.json'), componentId: 'MissingFit' };
    const inventories = [structuredClone(require('../blueprints/pump-handover/erp.json'))];
    inventories[0].items[0].specificationId = 'urn:unknown';
    const { issues } = await validate({ examples: { aas, measurement, inventories } });
    for (const suffix of [':bpfoOrder', ':installation', ':specification']) {
        assert.ok(issues.some(i => i.path?.endsWith(suffix)), suffix);
    }
});

test('CLI reports the broken record, path and constraint, with separate input errors', async () => {
    const run = file => spawnSync(process.execPath,
        [require.resolve('../knowledge/shacl'), '--equipment', file, '--json'], { encoding: 'utf8' });
    const result = run(require.resolve('../knowledge/shacl/invalid.example.ttl'));
    assert.equal(result.status, 1);
    const { issues } = JSON.parse(result.stdout);
    assert.equal(issues.length, 2);
    assert.ok(issues.every(i => i.focus === 'urn:demo:fit'));
    assert.ok(issues.some(i => i.path === eq + 'component' && i.constraint === 'MinCountConstraintComponent'));
    assert.ok(issues.some(i => i.path === eq + 'installedAt' && i.constraint === 'LessThanConstraintComponent'));
    assert.equal(run(__filename).status, 2);
    assert.equal((await validate({ equipment: '' })).conforms, false);
});
