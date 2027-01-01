'use strict';

const { before, test } = require('node:test');
const assert = require('node:assert/strict');
const { Parser, Store } = require('n3');
const { buildGraph, frames, eventRef, query, turtle } = require('../knowledge/graph');
const { replayFrames } = require('../blueprints/pump-handover/offline');

let reports, graph;
const event = id => eventRef(frames.find(f => f.eventId === id));
const original = event('demo-pump-01-0730');
const completion = '2026-05-13T09:00:00Z';

before(async () => {
    reports = await replayFrames(frames);
    graph = await buildGraph(reports);
});

test('Turtle round trip preserves answers without access to the original JSON reports', async () => {
    const restored = new Store(new Parser().parse(await turtle(graph)));
    assert.equal(restored.size, graph.size);
    assert.deepEqual(query(restored, original, completion), query(graph, original, completion));
    const result = query(restored, original);
    assert.ok(result.production.match.lot.endsWith(':LOT-A'));
    assert.ok(result.stock.warehouse.endsWith(':MRO-01'));
    assert.equal(result.stock.available, 3);
    assert.deepEqual(result.peers.map(p => p.asset.split(':').pop()).sort(), ['motor-01', 'pump-02']);
    assert.equal(result.hypotheses[0].indicator, 'BPFO');
    assert.equal(result.hypotheses[0].analyzer, reports[0].analyzerResult.analyzer.id);
    assert.equal(result.hypotheses[0].configuredVersion, reports[0].analyzerResult.analyzer.version);
});

test('only the exact hypothesis receives the later inspection, with capture evidence preserved', () => {
    const first = query(graph, original);
    assert.deepEqual(first.hypotheses[0].reviews, []);
    assert.deepEqual(query(graph, original, '2026-05-13T08:59:59.999Z').hypotheses[0].reviews, []);
    const after = query(graph, original, '2026-05-13T18:00:00+09:00');
    assert.deepEqual(after.production, first.production);
    assert.deepEqual(after.stock, first.stock);
    const [review] = after.hypotheses[0].reviews;
    assert.equal(after.hypotheses[0].status, 'suspected');
    assert.ok(review.outcome.endsWith(':Confirmed'));
    assert.ok(review.workOrder.endsWith(':WO-104'));
    assert.equal(review.removedPart, first.part);
    assert.deepEqual(query(graph, event('lot-change'), completion).hypotheses[0].reviews, []);
    const replacement = query(graph, event('demo-completed'));
    assert.equal(replacement.part, review.installedPart);
    assert.deepEqual(replacement.hypotheses, []);
    assert.equal(replacement.production.status, 'outside-coverage');
    assert.equal(replacement.peers.length, 1);
    assert.ok(replacement.peers[0].installation.endsWith(':FitNDE'));
});

test('site, time and ambiguous production remain scoped to the event', () => {
    const west = query(graph, event('west'));
    assert.equal(west.stock.available, 4);
    assert.ok(west.stock.item.endsWith(':factory-02:SP-77'));
    assert.deepEqual(west.peers, []);
    assert.equal(query(graph, event('motor-nde')).stock.available, 0);
    const gap = query(graph, event('gap'));
    assert.equal(gap.production.status, 'unmatched');
    assert.deepEqual(gap.production.candidates, []);
    const overlap = query(graph, event('overlap'));
    assert.equal(overlap.production.match, null);
    assert.deepEqual(overlap.production.candidates.map(r => r.lot.split(':').pop()).sort(), ['LOT-C', 'LOT-D']);
    assert.throws(() => query(graph, original, '2026-05-11T00:00:00Z'), /precedes/);
    assert.throws(() => query(graph, 'urn:missing'), /Unknown observation/);
});

test('duplicate events and dangling evidence cannot pass graph construction', async () => {
    await assert.rejects(buildGraph([reports[0], reports[0]]), /Duplicate event/);
    const report = structuredClone(reports[0]);
    report.diagnosis.hypotheses[0].supportedBy = 'urn:missing:evidence';
    await assert.rejects(buildGraph([report]), /SHACL:.*supportedBy/);
});
