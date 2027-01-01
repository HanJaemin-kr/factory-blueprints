'use strict';

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { dataset } = require('../blueprints/pump-handover/anomaly/signals');
const { compare, summarize } = require('../blueprints/pump-handover/anomaly');
const { fit, createDetector } = require('../blueprints/pump-handover/anomaly/model');
const { runAnalyzer } = require('../contracts/analyzer');

let data, model, result;
before(async () => {
    data = await dataset();
    model = fit(data.reference, data.calibration);
    result = await compare(data);
});

test('reference, calibration and evaluation are disjoint and both adapters see the same held-out frames', async () => {
    const inputs = [...data.reference, ...data.calibration, ...data.evaluation.map(r => r.input)];
    assert.equal(new Set(inputs.map(i => i.event)).size, 100);
    assert.equal(new Set(inputs.map(i => i.capturedAt)).size, 100);
    assert.deepEqual(result.counts, { reference: 40, calibration: 20, evaluation: 40 });
    assert.equal(result.rows.length, 40);
    assert.ok(result.rows.every((r, i) => r.event === data.evaluation[i].input.event && r.disagree !== null));
    const duplicate = { ...data.evaluation[0], input: data.calibration[0] };
    await assert.rejects(compare({ ...data, evaluation: [duplicate] }), /Repeated evaluation/);
    assert.throws(() => fit(data.reference, [...data.calibration, data.reference[0]]), /Repeated/);
});

test('threshold is the 19th of 20 calibration distances and scoring leaves the model unchanged', async () => {
    const copy = structuredClone(model);
    const detect = createDetector(model);
    const distances = data.calibration.map(i => detect(i).metrics.knnDistance.value).sort((a, b) => a - b);
    assert.equal(model.threshold, distances[18]);
    const input = data.evaluation.at(-1).input;
    const out = await runAnalyzer(input, detect);
    assert.equal(out.findings[0].fault, 'signal-anomaly');
    assert.equal(out.metrics.knnDistance.unit, '1');
    assert.equal(out.metrics.rms.unit, 'g');
    assert.deepEqual(out, await runAnalyzer({ ...input, event: 'urn:example:other' }, detect).then(r => ({ ...r, event: input.event })));
    assert.deepEqual(model, copy);
});

test('synthetic regression records false positives as well as missed single shocks', () => {
    assert.deepEqual([result.summary.rules.tp, result.summary.rules.fp, result.summary.rules.fn], [16, 0, 8]);
    assert.deepEqual([result.summary.ml.tp, result.summary.ml.fp, result.summary.ml.fn], [24, 10, 0]);
    assert.ok(result.rows.filter(r => r.scenario === 'single-shock').every(r => !r.rules.alert && r.ml.alert));
    assert.ok(result.rows.filter(r => r.scenario === 'load-change').every(r => !r.anomaly && r.ml.alert));
    assert.equal(result.summary.ml.falsePositiveRate, 10 / 16);
    assert.equal(result.summary.rules.recall, 16 / 24);
});

test('alternate normal profile keeps the evaluation inputs and rule decisions fixed', async () => {
    const alternate = await dataset({ includeLoad: true });
    assert.deepEqual(alternate.evaluation, data.evaluation);
    const second = await compare(alternate);
    assert.deepEqual(second.rows.map(r => r.rules), result.rows.map(r => r.rules));
    assert.notEqual(second.threshold, result.threshold);
    assert.equal(second.summary.ml.fp, 7);
    assert.equal(second.summary.ml.tp, 24);
});

test('different operating conditions and flat signals are unavailable, never true negatives', async () => {
    const detect = createDetector(model);
    for (const change of [
        i => { i.point += '-other'; }, i => { i.simulated = false; }, i => { i.context.rpm = 1200; },
        i => { i.context.specificationId = 'urn:other'; }, i => { i.signal.unit = 'mm/s'; },
        i => { i.signal.values.fill(0); }
    ]) {
        const input = structuredClone(data.evaluation[0].input);
        change(input);
        const out = await runAnalyzer(input, detect);
        assert.equal(out.status, 'unavailable');
        assert.equal(out.findings.length, 0);
    }
    assert.deepEqual(summarize([{ anomaly: false, ml: { alert: null } }], 'ml'), {
        tp: 0, fp: 0, tn: 0, fn: 0, unavailable: 1, precision: null, recall: null, falsePositiveRate: null
    });
});
