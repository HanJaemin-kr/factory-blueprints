'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { findings, FAULTS } = require('node-red-contrib-vibration/lib/diagnose');
const { compileModes, classifyFindings } = require('../knowledge/failure');
const { compile, lookup } = require('../knowledge/equipment');
const { compileRules, traceDiagnosis } = require('../knowledge/diagnosis');

const catalog = compileRules();
const modes = compileModes();
const capturedAt = '2026-05-12T08:00:00Z';
const pump = lookup(compile(), 'factory-01', 'pump-01', 'pump-bearing-radial', capturedAt);
const bearing = Object.fromEntries(Object.keys(FAULTS).map((key, i) =>
    [key, { harmonics: 3, ratio: 6, freq: 90 + i }]));
const shaft = { x1: 4, x2: 1, x2_x1: 0.25 };

function trace(result, input, equipment = pump) {
    return traceDiagnosis(catalog, {
        semantics: { refs: { event: 'urn:test:event', point: 'urn:test:point' } },
        measurement: { capturedAt, simulated: true }, findings: input,
        failureModes: classifyFindings(modes, equipment, input)
    }, result);
}

test('all six hypotheses trace back to their own analyzer indicators and evidence', () => {
    const seen = new Set();
    for (const result of [{ bearing, shaft }, { shaft: { x1: 2, x2: 4, x2_x1: 2 } }]) {
        const input = findings(result);
        const dx = trace(result, input);
        assert.equal(dx.status, 'suspected');
        assert.equal(dx.hypotheses.length, input.length);
        for (const h of dx.hypotheses) {
            const e = dx.evidence.find(item => item.id === h.supportedBy);
            const f = input[e.findingIndex];
            seen.add(f.fault);
            assert.equal(h.status, 'suspected');
            assert.equal(h.confidence, f.confidence);
            assert.equal(e.text, f.evidence);
            assert.equal(e.generatedBy, dx.analysis.id);
            assert.equal(dx.analysis.analyzes, dx.observation.id);
            assert.equal(h.mode, modes.find(m => m.code === f.fault).mode);
            assert.equal(FAULTS[e.indicator] ?? ({ '1X': 'unbalance', '2X': 'misalignment' })[e.indicator], f.fault);
            assert.deepEqual(e.metrics, bearing[e.indicator] ?? result.shaft);
            assert.equal(h.target, bearing[e.indicator] ? pump.part : pump.asset);
        }
    }
    assert.equal(seen.size, 6);
});

test('missing signals, text, unknown codes and unresolved targets cannot produce a hypothesis', () => {
    const input = findings({ shaft });
    assert.equal(trace({}, undefined).status, 'unavailable');
    assert.equal(trace({}, []).status, 'no-finding');
    assert.equal(trace({}, input).status, 'unresolved');
    const conflict = trace({ shaft }, input, { status: 'conflict' });
    assert.equal(conflict.evidence.length, 1);
    assert.equal(conflict.hypotheses.length, 0);
    assert.equal(conflict.unresolved[0].reason, 'unresolved-target');
    const mixed = trace({ shaft }, [{ fault: 'unknown' }, { ...input[0], evidence: ' ' }, ...input]);
    assert.equal(mixed.status, 'partial');
    assert.deepEqual(mixed.unresolved.map(u => u.reason), ['unknown-code', 'missing-evidence']);
    assert.equal(mixed.hypotheses.length, 1);
    assert.equal(mixed.evidence[0].findingIndex, 2);
});

test('catalog rejects missing, duplicate and mismatched analyzer mappings', () => {
    const ttl = fs.readFileSync(require.resolve('../knowledge/diagnosis/diagnosis.ttl'), 'utf8');
    assert.throws(() => compileRules(ttl.replace(/^dx:OuterRaceRule.*$/m, '')), /Missing diagnosis/);
    assert.throws(() => compileRules(ttl.replace('fm:OuterRace', 'fm:Cage')), /Invalid method|duplicate/);
    assert.throws(() => compileRules(ttl.replace('"BPFO"', '"BPFI"')), /Invalid method/);
    assert.throws(() => compileRules(ttl.replace('usesMethod dx:EnvelopeHarmonics', 'usesMethod dx:ShaftHarmonics')), /Invalid method/);
});
