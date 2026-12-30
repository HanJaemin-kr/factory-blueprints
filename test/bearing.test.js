'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const aas = require('../blueprints/pump-handover/aas.json');
const lookup = require('../blueprints/pump-handover/bearing');
const source = require('../blueprints/pump-handover/sync-flow');
const flow = require('../blueprints/pump-handover/flows.json');
const captured = '2026-05-12T08:00:00Z';

test('the importable flow embeds the current AAS data and resolver', () => {
    assert.equal(flow.find(n => n.name === 'Resolve bearing from AAS').func, source(),
        'Run node blueprints/pump-handover/sync-flow.js');
});

test('the replacement takes effect at the exact installation time for pump-01 only', async () => {
    const before = await lookup(aas, 'pump-01', '2026-05-13T08:59:59.999Z');
    const after = await lookup(aas, 'pump-01', '2026-05-13T18:00:00+09:00');
    assert.equal(before.model, 'BearingA');
    assert.equal(after.model, 'BearingB');
    assert.equal(after.bpfo, 4);
    assert.deepEqual(await lookup(aas, 'pump-02', '2026-05-13T09:00:00Z'), before);
});

test('unknown assets, missing coverage and ambiguous times stop the lookup', async () => {
    await assert.rejects(() => lookup(aas, 'pump-03', captured), /pump shell/);
    await assert.rejects(() => lookup(aas, 'pump-01', '2026-04-01T00:00:00Z'), /active bearing/);
    await assert.rejects(() => lookup(aas, 'pump-01', '2026-05-12T08:00:00'), /timestamp/);
    const copy = structuredClone(aas);
    const history = copy.submodels[0].submodelElements;
    history.push(structuredClone(history[0]));
    await assert.rejects(() => lookup(copy, 'pump-01', captured), /active bearing/);
});

test('shared specification edits affect both pumps and broken references fail closed', async () => {
    const copy = structuredClone(aas);
    const spec = copy.submodels.find(s => s.idShort === 'BearingA');
    const order = spec.submodelElements.find(p => p.idShort === 'BpfoOrder');
    order.value = '3.8';
    for (const pump of ['pump-01', 'pump-02']) {
        assert.equal((await lookup(copy, pump, captured)).bpfo, 3.8);
    }
    order.value = '0';
    await assert.rejects(() => lookup(copy, 'pump-01', captured), /BPFO order/);
    spec.id += '-missing';
    await assert.rejects(() => lookup(copy, 'pump-01', captured), /referenced submodel/);
});
