'use strict';

const { describeMeasurement } = require('../../../knowledge/core');
const terms = require('../../../knowledge/core.json');
const metadata = require('../../../contracts/measurement.example.json');
const { vibrationInput } = require('../../../contracts/analyzer/vibration');
const resolveBearing = require('../bearing');

const scenarios = [
    { name: 'baseline', anomaly: false },
    { name: 'load-change', anomaly: false },
    { name: 'weak-impacts', anomaly: true },
    { name: 'impacts', anomaly: true },
    { name: 'single-shock', anomaly: true }
];

// Labels describe injected signal changes only. The rules do not provide the labels.
function waveform(seed, scenario) {
    let state = seed;
    function random() {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    }
    for (let i = 0; i < 8; i++) random();
    const noise = 0.009 + 0.002 * random();
    const rotation = (scenario === 'load-change' ? 0.008 : 0.0035) + 0.001 * random();
    const phase = random() * 2 * Math.PI;
    const delay = random() / 90;
    const shock = 0.1 + random() * 0.8;
    const amplitude = scenario === 'weak-impacts' ? 0.002 + 0.006 * random() : 0.15 + 0.10 * random();
    return Array.from({ length: metadata.sampleCount }, (_, i) => {
        const t = i / metadata.sampleRateHz;
        const base = noise * (random() - 0.5) + rotation * Math.sin(2 * Math.PI * 25 * t + phase);
        if (scenario === 'baseline' || scenario === 'load-change') return base;
        // Independent of the AAS lookup used by the rule adapter.
        const age = scenario === 'single-shock' ? t - shock : t + delay - Math.floor((t + delay) * 90) / 90;
        return age < 0 ? base : base + amplitude * Math.exp(-900 * age) * Math.sin(2 * Math.PI * 3000 * age);
    });
}

async function dataset({ includeLoad = false } = {}) {
    const bearing = await resolveBearing(require('../aas.json'), metadata.assetId, metadata.capturedAt);
    function sample(index, scenario = 'baseline') {
        const seed = 15000 + index;
        const capturedAt = new Date(Date.parse(metadata.capturedAt) + index * 1000).toISOString();
        const m = { ...metadata, capturedAt, receivedAt: capturedAt, eventId: 'comparison-' + seed + (index < 60 && scenario === 'load-change' ? '-b' : '') };
        const input = vibrationInput(m, describeMeasurement(terms, m).refs, bearing, waveform(seed, scenario));
        return input;
    }
    const normal = i => sample(i, includeLoad && i % 2 ? 'load-change' : 'baseline');
    const reference = Array.from({ length: 40 }, (_, i) => normal(i));
    const calibration = Array.from({ length: 20 }, (_, i) => normal(40 + i));
    const evaluation = scenarios.flatMap(({ name, anomaly }, group) =>
        Array.from({ length: 8 }, (_, i) => ({ scenario: name, anomaly, input: sample(60 + group * 8 + i, name) })));
    return { normalProfile: includeLoad ? 'baseline-and-load' : 'baseline', reference, calibration, evaluation };
}

module.exports = { dataset, scenarios };
