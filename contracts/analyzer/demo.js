'use strict';

const { runAnalyzer } = require('./index');
const { vibrationInput, analyzeVibration } = require('./vibration');
const { describeMeasurement } = require('../../knowledge/core');
const sampleFrame = require('../../blueprints/pump-handover/publish');
const resolveBearing = require('../../blueprints/pump-handover/bearing');

async function exampleInput(scenario) {
    const measurement = { ...require('../measurement.example.json'), eventId: 'analyzer-demo-' + scenario };
    const frame = sampleFrame(measurement.assetId, scenario);
    const { refs } = describeMeasurement(require('../../knowledge/core.json'), measurement);
    const bearing = await resolveBearing(require('../../blueprints/pump-handover/aas.json'),
        measurement.assetId, measurement.capturedAt);
    return vibrationInput(measurement, refs, bearing, frame.samples);
}

// A second adapter needs no bearing or shaft-specific fields.
function rms({ schemaVersion, event, point, signal }) {
    const squares = signal.values.reduce((sum, x) => sum + x * x, 0);
    return {
        schemaVersion, event, point, analyzer: { id: 'sample-rms', version: '1.0' },
        status: 'ok', metrics: { rms: { value: Math.sqrt(squares / signal.values.length), unit: signal.unit } },
        findings: [], warnings: ['RMS only. No fault classification performed.']
    };
}

async function demo() {
    const rows = [];
    for (const scenario of ['baseline', 'impacts']) {
        const input = await exampleInput(scenario);
        for (const adapter of [analyzeVibration, rms]) {
            const result = await runAnalyzer(input, adapter);
            const { analyzer, metrics, findings } = result;
            const metric = metrics.rms ?? metrics['BPFO.freq'];
            rows.push({ scenario, analyzer: analyzer.id, version: analyzer.version,
                metric: metrics.rms ? 'RMS' : 'BPFO', value: Number(metric.value.toFixed(6)), unit: metric.unit,
                findings: findings.map(f => f.fault).join(', ') || '—' });
            if (process.argv.includes('--details')) console.log(JSON.stringify(result, null, 2));
        }
    }
    console.table(rows);
}

if (require.main === module) demo().catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = { exampleInput, rms };
