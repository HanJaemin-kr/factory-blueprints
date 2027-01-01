'use strict';

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('n3');
const { buildGraph, frames, eventRef } = require('../knowledge/graph');
const { ns } = require('../knowledge/graph/build');
const { replayFrames } = require('../blueprints/pump-handover/offline');
const { evaluate, validateCases } = require('../knowledge/questions');
const cases = require('../knowledge/questions/cases.json');

let graph;
before(async () => {
    validateCases(cases);
    graph = await buildGraph(await replayFrames(frames));
});

for (const pair of cases) {
    test('field question and counterexample | ' + pair.id, () => {
        for (const row of evaluate(graph, pair)) {
            assert.deepEqual(row.differences, [], JSON.stringify(row));
        }
    });
}

test('invalid or indistinguishable pairs cannot pass silently', () => {
    for (const change of [
        p => { p.example.event = 'missing'; },
        p => { p.counterexample.reviewAsOf = '2026-05-11T00:00:00Z'; },
        p => { p.example.expect = {}; },
        p => { p.example.expect.availble = 0; },
        p => { p.example.expect.available = '0'; },
        p => { p.counterexample.event = p.example.event; },
        p => { p.counterexample.expect = p.example.expect; }
    ]) {
        const pair = structuredClone(cases[0]);
        change(pair);
        assert.throws(() => validateCases([pair]));
    }
    assert.throws(() => validateCases([cases[0], cases[0]]), /Duplicate/);
    assert.throws(() => validateCases([]));
});

test('missing stock quantity is distinguishable from a real zero', () => {
    const changed = new Store(graph.getQuads(null, null, null, null));
    const event = eventRef(frames.find(f => f.eventId === 'motor-nde'));
    const [balance] = changed.getObjects(event, ns.pm + 'observedBalance', null);
    changed.removeQuads(changed.getQuads(balance, ns.pm + 'available', null, null));
    const [good, bad] = evaluate(changed, cases.find(c => c.id === 'reserved-stock'));
    assert.deepEqual(good.differences, []);
    assert.deepEqual(bad.differences, [{ field: 'available', expected: 0, actual: null }]);
});

test('list order is irrelevant but a repeated or missing candidate is a regression', () => {
    const pair = structuredClone(cases.find(c => c.id === 'lot-overlap'));
    const lots = pair.counterexample.expect.candidateLots;
    lots.reverse();
    assert.deepEqual(evaluate(graph, pair)[1].differences, []);
    lots[0] = lots[1];
    const [diff] = evaluate(graph, pair)[1].differences;
    assert.equal(diff.field, 'candidateLots');
    assert.notDeepEqual(diff.actual, diff.expected);
});
