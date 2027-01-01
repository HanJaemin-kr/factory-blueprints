'use strict';

const { runAnalyzer } = require('../../../contracts/analyzer');
const { analyzeVibration, analyzer: rules } = require('../../../contracts/analyzer/vibration');
const { createDetector, fit, features, analyzer: ml } = require('./model');
const { dataset, scenarios } = require('./signals');

function summarize(rows, key) {
    const counts = { tp: 0, fp: 0, tn: 0, fn: 0, unavailable: 0 };
    for (const row of rows) {
        const alert = row[key].alert;
        if (alert === null) counts.unavailable++;
        else if (alert) counts[row.anomaly ? 'tp' : 'fp']++;
        else counts[row.anomaly ? 'fn' : 'tn']++;
    }
    const { tp, fp, tn, fn } = counts;
    const ratio = (a, b) => b ? a / b : null;
    return { ...counts, precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn),
        falsePositiveRate: ratio(fp, fp + tn) };
}

function verdict(result) {
    return { alert: result.status === 'ok' ? result.findings.length > 0 : null,
        findings: result.findings, warnings: result.warnings };
}

async function compare({ normalProfile, reference, calibration, evaluation }) {
    const model = fit(reference, calibration);
    const detect = createDetector(model);
    const seen = new Set([...reference, ...calibration].map(input => input.event));
    const rows = [];
    for (const { scenario, anomaly, input } of evaluation) {
        if (seen.has(input.event)) throw new Error('Repeated evaluation event: ' + input.event);
        if (typeof anomaly !== 'boolean') throw new Error('Expected a boolean reference label');
        seen.add(input.event);
        const rule = await runAnalyzer(input, analyzeVibration);
        const prediction = await runAnalyzer(input, detect);
        const a = verdict(rule);
        const b = verdict(prediction);
        rows.push({ event: input.event, point: input.point, capturedAt: input.capturedAt, scenario, anomaly,
            rules: { ...a, bpfoHz: rule.metrics['BPFO.freq']?.value ?? null, ratio: rule.metrics['BPFO.ratio']?.value ?? null },
            ml: { ...b, distance: prediction.metrics.knnDistance?.value ?? null,
                features: Object.fromEntries(features.map(key => [key, prediction.metrics[key] ?? null])) },
            disagree: a.alert === null || b.alert === null ? null : a.alert !== b.alert });
    }
    return {
        normalProfile, simulated: evaluation.every(row => row.input.simulated), analyzers: { rules, ml }, features, k: model.k, threshold: model.threshold,
        counts: { reference: reference.length, calibration: calibration.length, evaluation: rows.length },
        summary: { rules: summarize(rows, 'rules'), ml: summarize(rows, 'ml') }, rows
    };
}

async function main(args) {
    if (args[0] === '--html') {
        if (args.length !== 2) throw new Error('Expected --html NEW_FILE.html');
        const fs = require('node:fs');
        const template = fs.readFileSync(require.resolve('./report.template.html'), 'utf8');
        const results = [];
        for (const includeLoad of [false, true]) results.push(await compare(await dataset({ includeLoad })));
        const json = JSON.stringify(results).replace(/</g, '\\u003c');
        fs.writeFileSync(args[1], template.replace('__RESULTS__', () => json), { flag: 'wx' });
        console.log(args[1]);
        return;
    }
    if (args.some(a => !['--json', '--details', '--include-load'].includes(a))) throw new Error('Unknown comparison option');
    const result = await compare(await dataset({ includeLoad: args.includes('--include-load') }));
    if (args.includes('--json')) return console.log(JSON.stringify(result, null, 2));
    console.log('Simulated pump |', result.normalProfile, result.counts, result.k + '-NN threshold', result.threshold);
    console.table(scenarios.map(({ name, anomaly }) => {
        const group = result.rows.filter(r => r.scenario === name);
        return { scenario: name, anomaly, frames: group.length,
            rules: group.filter(r => r.rules.alert).length, ml: group.filter(r => r.ml.alert).length,
            disagree: group.filter(r => r.disagree).length, unavailable: group.filter(r => r.disagree === null).length };
    }));
    console.table(result.summary);
    if (args.includes('--details')) console.log(JSON.stringify(result.rows.filter(r => r.disagree !== false), null, 2));
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});

module.exports = { compare, summarize };
