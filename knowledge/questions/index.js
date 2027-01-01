'use strict';

const fs = require('node:fs');
const { isDeepStrictEqual } = require('node:util');
const Ajv = require('ajv');
const { frames, eventRef, query, buildGraph } = require('../graph');
const { replayFrames } = require('../../blueprints/pump-handover/offline');
const timestamp = require('../../blueprints/pump-handover/timestamp');
const check = new Ajv({ allErrors: true }).compile(require('./cases.schema.json'));
const sides = ['example', 'counterexample'];
const byId = new Map(frames.map(frame => [frame.eventId, frame]));

// Compare lists as multisets. Reordering RDF triples must not change the verdict.
const normalize = value => Array.isArray(value) ? [...value].sort() : value;

function validateCases(cases) {
    if (!check(cases)) throw new Error('Invalid question file: ' + JSON.stringify(check.errors));
    const ids = new Set();
    for (const pair of cases) {
        if (ids.has(pair.id)) throw new Error('Duplicate question: ' + pair.id);
        ids.add(pair.id);
        const inputs = sides.map(side => {
            const row = pair[side];
            const frame = byId.get(row.event);
            if (!frame) throw new Error(pair.id + ': unknown event ' + row.event);
            const at = timestamp(frame.capturedAt, 'capture');
            const cutoff = timestamp(row.reviewAsOf ?? frame.capturedAt, 'review');
            if (cutoff < at) throw new Error(pair.id + ': review precedes capture');
            return [row.event, cutoff];
        });
        const a = pair.example.expect;
        const b = pair.counterexample.expect;
        if (isDeepStrictEqual(...inputs) || !Object.keys(a).some(key => Object.hasOwn(b, key) &&
            !isDeepStrictEqual(normalize(a[key]), normalize(b[key])))) {
            throw new Error(pair.id + ': supply distinct inputs and a contrasting expected field');
        }
    }
}

// Strip only the known resource type. Site, line and publisher keys stay intact.
function compact(value, kind) {
    if (value === null) return null;
    const prefix = 'urn:factory-blueprints:' + kind + ':';
    if (!value?.startsWith(prefix)) throw new Error('Expected ' + kind + ' IRI, got ' + value);
    return value.slice(prefix.length);
}

function answer(result) {
    const { production, stock, hypotheses } = result;
    const reviews = hypotheses.flatMap(h => h.reviews);
    return {
        part: compact(result.part, 'ref:part'),
        specification: compact(result.specification, 'bearing'),
        peerInstallations: result.peers.map(p => compact(p.installation, 'ref:installation')),
        productionStatus: production.status,
        order: production.match ? compact(production.match.order, 'ref:ProductionOrder') : null,
        lot: production.match ? compact(production.match.lot, 'ref:Lot') : null,
        candidateLots: production.candidates.map(r => compact(r.lot, 'ref:Lot')),
        stockStatus: stock.status,
        item: compact(stock.item ?? null, 'ref:Item'),
        warehouse: compact(stock.warehouse ?? null, 'ref:Warehouse'),
        unit: stock.unit ?? null, onHand: stock.onHand ?? null, reserved: stock.reserved ?? null,
        available: stock.available,
        diagnosis: result.diagnosis,
        indicators: hypotheses.map(h => h.indicator),
        modes: hypotheses.map(h => compact(h.mode, 'failure')),
        targets: hypotheses.map(h => compact(h.target, 'ref')),
        evidence: hypotheses.map(h => compact(h.evidence, 'ref:event')),
        outcomes: reviews.map(r => compact(r.outcome, 'maintenance')),
        workOrders: reviews.map(r => compact(r.workOrder, 'ref:work-order'))
    };
}

function checkAnswer(pair, side, result) {
    const { event, expect } = pair[side];
    const actual = answer(result);
    const differences = [];
    for (const [field, expected] of Object.entries(expect)) {
        if (!isDeepStrictEqual(normalize(actual[field]), normalize(expected))) {
            differences.push({ field, expected, actual: actual[field] });
        }
    }
    const observed = Object.fromEntries(Object.keys(expect).map(key => [key, actual[key]]));
    return { id: pair.id, side, event, reviewAsOf: result.reviewAsOf, expected: expect, observed, differences };
}

function evaluate(graph, pair) {
    return sides.map(side => {
        const { event, reviewAsOf } = pair[side];
        const result = query(graph, eventRef(byId.get(event)), reviewAsOf);
        return checkAnswer(pair, side, result);
    });
}

async function main(args) {
    const json = args.includes('--json');
    const options = args.filter(arg => arg !== '--json');
    if (options[0] === '--file' && !options[1]) throw new Error('Missing question file');
    const cases = options[0] === '--file'
        ? JSON.parse(fs.readFileSync(options.splice(0, 2)[1], 'utf8').replace(/^\uFEFF/, '')) : require('./cases.json');
    validateCases(cases);
    const [id] = options;
    if (id === '--list' && options.length === 1) {
        const questions = cases.map(c => ({ id: c.id, ...c.question }));
        return json ? console.log(JSON.stringify(questions, null, 2)) : console.table(questions);
    }
    const selected = id ? cases.filter(c => c.id === id) : cases;
    if (!selected.length || options.length > 1) throw new Error('Expected [--file FILE] [question-id] [--json] or --list');
    const graph = await buildGraph(await replayFrames(frames));
    const results = selected.flatMap(pair => evaluate(graph, pair));
    const failures = results.filter(row => row.differences.length);
    const summary = { questions: selected.length, checks: results.length, failed: failures.length };
    if (json) console.log(JSON.stringify({ ...summary, results }, null, 2));
    else {
        for (const pair of selected) {
            const failed = failures.some(row => row.id === pair.id);
            console.log((failed ? 'FAIL ' : 'PASS ') + pair.id + ' | ' + pair.question.ko + ' | ' + pair.question.en);
        }
        for (const failure of failures) console.error(JSON.stringify(failure, null, 2));
        console.log(summary);
    }
    if (failures.length) process.exitCode = 1;
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 2;
});

module.exports = { validateCases, evaluate, checkAnswer };
