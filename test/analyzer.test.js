'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { runAnalyzer, assertInput, assertOutput } = require('../contracts/analyzer');
const { analyzeVibration } = require('../contracts/analyzer/vibration');
const { exampleInput, rms } = require('../contracts/analyzer/demo');
const { replayFrames } = require('../blueprints/pump-handover/offline');
const handover = require('../blueprints/pump-handover/handover');

test('the standalone adapter reproduces the Node-RED result for the same waveform', async () => {
    const input = await exampleInput('impacts');
    const expected = await runAnalyzer(input, analyzeVibration);
    const [report] = await replayFrames([{ capturedAt: input.capturedAt, eventId: 'analyzer-demo-impacts' }]);
    assert.deepEqual(JSON.parse(JSON.stringify(report.analyzerResult)), expected);
    assert.equal(expected.metrics['BPFO.freq'].value, 90);
    assert.equal(expected.metrics['BPFO.freq'].unit, 'Hz');
    assert.equal(expected.findings[0].fault, 'outer-race');
    assert.equal(report.bpfoRatio, expected.metrics['BPFO.ratio'].value);
    assert.equal(report.diagnosis.analysis.analyzer, expected.analyzer.id);
    assert.equal(report.diagnosis.analysis.configuredVersion, expected.analyzer.version);
    assert.ok(!JSON.stringify(report).includes('"samples"'));
    assert.ok(!JSON.stringify(report).includes('"values"'));

    const unavailable = { ...expected, status: 'unavailable', metrics: {}, findings: [], warnings: ['Missing channel'] };
    const message = { ...report, topic: report.assetId, payload: unavailable };
    const failed = handover(message).payload;
    assert.equal(failed.findings, null);
    assert.equal(failed.diagnosis.status, 'unavailable');
    assert.equal(failed.impact.status, 'unresolved');
    assert.equal(failed.bpfoHz, null);
    assert.deepEqual(failed.diagnosis.hypotheses, []);

    const other = { ...expected, analyzer: { id: 'other-model', version: '2' } };
    const alternative = handover({ ...report, topic: report.assetId, payload: other }).payload;
    assert.equal(alternative.diagnosis.analysis.analyzer, 'other-model');
    assert.equal(alternative.diagnosis.hypotheses.length, 0);
});

test('a generic async adapter can use another quantity without changing caller input', async () => {
    const input = await exampleInput('baseline');
    input.signal = { quantity: 'temperature', unit: 'degC', sampleRateHz: 0.5, values: [3, 4] };
    input.context = {};
    const result = await runAnalyzer(input, async copy => {
        const output = rms(copy);
        copy.signal.values[0] = 99;
        return output;
    });
    assert.deepEqual(input.signal.values, [3, 4]);
    assert.equal(result.metrics.rms.value, Math.sqrt(12.5));
    assert.equal(result.metrics.rms.unit, 'degC');
    await assert.rejects(runAnalyzer(input, analyzeVibration), /acceleration/);
});

test('baseline is distinct from unavailable and a thrown adapter error stays an error', async () => {
    const input = await exampleInput('baseline');
    const result = await runAnalyzer(input, analyzeVibration);
    assert.equal(result.status, 'ok');
    assert.deepEqual(result.findings, []);
    const missing = { ...result, status: 'unavailable', metrics: {}, warnings: ['No input'] };
    assertOutput(input, missing);
    assert.throws(() => assertOutput(input, { ...missing, warnings: [] }), /Analyzer output/);
    assert.throws(() => assertOutput(input, { ...missing, metrics: result.metrics }), /Analyzer output/);
    await assert.rejects(runAnalyzer(input, () => { throw new Error('Adapter failed'); }), /Adapter failed/);
});

test('reject malformed signals, identifiers, timestamps and versions before dispatch', async () => {
    const source = await exampleInput('baseline');
    for (const change of [
        i => { i.schemaVersion = '9'; }, i => { i.event = ' '; },
        i => { i.signal.values = []; }, i => { i.signal.values[0] = NaN; },
        i => { i.signal.sampleRateHz = 0; }, i => { i.capturedAt = '2026-02-30T00:00:00.000Z'; }
    ]) {
        const input = structuredClone(source);
        change(input);
        assert.throws(() => assertInput(input), /analyzer/i);
    }
});

test('reject wrong source identity, unit confusion, empty evidence and raw output samples', async () => {
    const input = await exampleInput('impacts');
    const source = await runAnalyzer(input, analyzeVibration);
    for (const change of [
        o => { o.event += '-other'; }, o => { o.point += '-other'; },
        o => { o.analyzer.version = ''; }, o => { o.findings[0].evidence = ' '; },
        o => { o.metrics['BPFO.freq'].unit = '1'; }, o => { o.metrics['BPFO.ratio'].value = Infinity; },
        o => { o.samples = [1]; }, o => { o.findings[0].confirmed = true; }
    ]) {
        const output = structuredClone(source);
        change(output);
        assert.throws(() => assertOutput(input, output), /Analyzer|Expected/);
    }
});
