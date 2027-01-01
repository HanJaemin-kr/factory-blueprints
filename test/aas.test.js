'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { compileAasTerms, checkInstallations } = require('../knowledge/aas');
const { readBearing } = require('../blueprints/pump-handover/bearing');
const mapping = require('../knowledge/aas/mapping.json');
const sample = require('../blueprints/pump-handover/aas.json');
const at = '2026-05-12T08:00:00Z';

test('all six installations resolve even when the two sites use different field names', async () => {
    const rows = await checkInstallations();
    assert.equal(rows.length, 6);
    assert.deepEqual([...new Set(rows.map(r => r.startField))].sort(), ['InstalledAt', 'MountedOn']);
    const data = structuredClone(sample);
    const spec = data.submodels.find(m => m.idShort === 'BearingA');
    spec.submodelElements[0].idShort = 'OuterRingOrder';
    const result = await readBearing(data, 'pump-01', at);
    assert.equal(result.bearing.bpfo, 3.6);
    assert.equal(result.aasMapping.bpfoOrder.idShort, 'OuterRingOrder');
    assert.equal(result.aasMapping.bpfoOrder.semanticId, mapping.bpfoOrder.semanticId);
});

test('a familiar idShort cannot override malformed, missing or conflicting semantics', async () => {
    for (const change of [
        p => { delete p.semanticId; },
        p => { p.semanticId.type = 'ModelReference'; },
        p => { p.semanticId.keys[0].type = 'Submodel'; },
        p => { p.semanticId.keys[0].value = 'urn:other:order'; },
        p => { p.semanticId.keys.push(p.semanticId.keys[0]); },
        p => { p.valueType = 'xs:string'; },
        p => { p.value = '0x10'; }
    ]) {
        const data = structuredClone(sample);
        change(data.submodels.find(m => m.idShort === 'BearingA').submodelElements[0]);
        await assert.rejects(readBearing(data, 'pump-01', at), /semanticId|BPFO order|mapping/);
    }
});

test('unknown removal semantics and duplicate properties cannot silently change the active interval', async () => {
    const data = structuredClone(sample);
    const fit = data.submodels[0].submodelElements[0];
    const removal = fit.value.find(p => p.idShort === 'RemovedAt');
    for (const term of ['urn:other:removedAt', mapping.installedAt.semanticId]) {
        removal.semanticId.keys[0].value = term;
        await assert.rejects(readBearing(data, 'pump-01', at), /unknown or duplicate/i);
    }
    const spec = structuredClone(sample);
    const elements = spec.submodels.find(m => m.idShort === 'BearingA').submodelElements;
    elements.push({ ...elements[0], idShort: 'OtherOrder' });
    await assert.rejects(readBearing(spec, 'pump-01', at), /exactly one BPFO/);
});

test('equipment history, ontology datatypes and dimensionless order are checked independently', async () => {
    const data = structuredClone(sample);
    data.submodels[0].submodelElements[0].value.find(p => p.idShort === 'RemovedAt').value = '2026-05-13T08:00:00Z';
    await assert.rejects(checkInstallations(data), /disagrees/);
    for (const patch of [{ unit: 'Hz' }, { valueType: 'xs:string' }, { semanticId: mapping.positionCode.semanticId }]) {
        const entries = structuredClone(mapping);
        Object.assign(entries.bpfoOrder, patch);
        assert.throws(() => compileAasTerms(entries), /Expected 1 for bearing.bpfo|range|equipment term/i);
    }
});
