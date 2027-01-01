'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { findings, FAULTS } = require('node-red-contrib-vibration/lib/diagnose');
const { compileModes, classifyFindings } = require('../knowledge/failure');
const { compile, lookup } = require('../knowledge/equipment');
const assessImpact = require('../blueprints/pump-handover/impact');

const modes = compileModes();
const rows = compile();
const at = '2026-05-12T08:00:00Z';
const pump = lookup(rows, 'factory-01', 'pump-01', 'pump-bearing-radial', at);
const motor = lookup(rows, 'factory-01', 'motor-01', 'motor-nde-radial', at);
const modeId = 'urn:factory-blueprints:failure:';

test('all four analyzer bearing codes resolve to distinct bilingual modes on the fitted bearing', () => {
    const bearing = Object.fromEntries(Object.keys(FAULTS).map(k => [k, { harmonics: 3, ratio: 6 }]));
    const input = findings({ bearing, shaft: { x1: 0, x2: 0, x2_x1: 0 } });
    const expected = { 'outer-race': 'OuterRace', 'inner-race': 'InnerRace', ball: 'RollingElement', cage: 'Cage' };
    assert.deepEqual(input.map(f => f.fault).sort(), Object.keys(expected).sort());
    assert.equal(modes.length, 6);
    assert.ok(modes.every(m => m.labels.ko && m.labels.en));
    for (const entry of classifyFindings(modes, motor, input)) {
        assert.equal(entry.mode, modeId + expected[entry.code]);
        assert.equal(entry.target, motor.part);
        assert.equal(entry.status, 'candidate');
        assert.equal(input[entry.findingIndex].confidence, 'high');
    }
});

test('shaft indicators resolve to equipment without blaming a bearing', () => {
    for (const [shaft, fault] of [
        [{ x1: 4, x2: 1, x2_x1: 0.25 }, 'unbalance'],
        [{ x1: 2, x2: 4, x2_x1: 2 }, 'misalignment']
    ]) {
        const input = findings({ shaft });
        for (const equipment of [pump, motor]) {
            const [result] = classifyFindings(modes, equipment, input);
            assert.equal(result.code, fault);
            assert.equal(result.target, equipment.asset);
            assert.equal(result.scope, 'asset');
        }
    }
});

test('replacement changes the target without changing the mode or modifying the findings', () => {
    const after = lookup(rows, 'factory-01', 'pump-01', 'pump-bearing-radial', '2026-05-13T09:00:00Z');
    const input = [{ fault: 'outer-race', confidence: 'high', confirmed: true }];
    const copy = structuredClone(input);
    const [a] = classifyFindings(modes, pump, input);
    const [b] = classifyFindings(modes, after, input);
    assert.equal(a.mode, b.mode);
    assert.notEqual(a.target, b.target);
    assert.equal(b.status, 'candidate');
    assert.ok(!('confirmed' in b));
    assert.deepEqual(input, copy);
    assert.deepEqual(classifyFindings(modes, pump, []), []);
});

test('unknown, unresolved and incompatible targets never create a part association', () => {
    for (const [equipment, fault, status] of [
        [pump, 'future-code', 'unknown-code'],
        [{ status: 'conflict' }, 'ball', 'unresolved-target'],
        [{ status: 'unmapped' }, 'cage', 'unresolved-target'],
        [{ ...pump, partType: 'urn:factory-blueprints:equipment:Component' }, 'inner-race', 'not-applicable']
    ]) {
        const input = [{ fault }];
        const matches = classifyFindings(modes, equipment, input);
        assert.equal(matches[0].status, status);
        assert.equal(matches[0].target, null);
        const impact = assessImpact({ equipment, findings: input, failureModes: matches, measurement: {} });
        assert.ok(impact.unknowns.includes('failure-mode.' + status));
        assert.deepEqual(impact.evidence.failureModes, []);
    }
});

test('mixed findings retain their original indexes and separate targets', () => {
    const input = ['unmapped', 'cage', 'misalignment'].map(fault => ({ fault }));
    const mapped = classifyFindings(modes, motor, input);
    const impact = assessImpact({ equipment: motor, findings: input, failureModes: mapped, measurement: {} });
    assert.deepEqual(impact.evidence.failureModes.map(m => [m.findingIndex, m.target]),
        [[1, motor.part], [2, motor.asset]]);
    assert.ok(impact.unknowns.includes('equipment-failure'));
});

test('reject duplicate codes, missing labels, missing targets and a wrong scope', () => {
    const source = fs.readFileSync(require.resolve('../knowledge/failure/failure.ttl'), 'utf8');
    for (const [from, to, reason] of [
        ['"ball"', '"cage"', /duplicate/],
        ['"Inner race fault"@en', '"Inner race fault"@fr', /label/],
        ['eq:Bearing', 'eq:Unknown', /applicability/],
        ['eq:Bearing', 'eq:Motor', /applicability/],
        ['fm:OuterRace a fm:BearingMode', 'fm:OuterRace a fm:Unknown', /group/]
    ]) assert.throws(() => compileModes(source.replace(from, to)), reason);
});
