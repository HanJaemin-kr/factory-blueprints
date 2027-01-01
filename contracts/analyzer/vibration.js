'use strict';

const analyzer = {
    id: 'node-red-contrib-vibration',
    version: require('../../package.json').dependencies['node-red-contrib-vibration']
};

function vibrationInput(measurement, refs, bearing, samples) {
    if (!Array.isArray(samples) || samples.length !== measurement.sampleCount) {
        throw new Error('Analyzer sample count mismatch');
    }
    return {
        schemaVersion: '1.0', event: refs.event, point: refs.point,
        capturedAt: measurement.capturedAt, simulated: measurement.simulated,
        signal: { quantity: 'acceleration', unit: measurement.accelerationUnit,
            sampleRateHz: measurement.sampleRateHz, values: samples },
        context: { rpm: measurement.rpm, bpfoOrder: bearing.bpfo, specificationId: bearing.specificationId }
    };
}

function vibrationOptions(input) {
    const { signal, context } = input;
    if (signal.quantity !== 'acceleration' || signal.unit !== 'g' ||
        signal.sampleRateHz <= 8000 || signal.sampleRateHz > 65536 || signal.values.length !== signal.sampleRateHz || !context.rpm || !context.bpfoOrder || !context.specificationId) {
        throw new Error('Expected one second of acceleration in g, RPM and bearing specification');
    }
    return { rpm: context.rpm, bearing: { bpfo: context.bpfoOrder }, unit: signal.unit,
        band: [2000, 4000], threshold: 3, shaftMin: 2.8, findings: true };
}

function vibrationOutput(identity, result) {
    const { event, point } = identity;
    const output = { schemaVersion: '1.0', event, point, analyzer: { ...analyzer },
        status: 'ok', metrics: {}, findings: result.findings, warnings: result.warnings ?? [] };
    function metric(name, value, unit) {
        output.metrics[name] = { value, unit };
    }
    metric('speed.rpm', result.speed.rpm, 'rpm');
    for (const key of ['x1', 'x2', 'x3', 'x2_x1']) {
        metric('shaft.' + key, result.shaft[key], key === 'x2_x1' ? '1' : 'mm/s');
    }
    for (const [indicator, metrics] of Object.entries(result.bearing ?? {})) {
        if (!metrics) continue;
        for (const [key, unit] of Object.entries({ order: '1', freq: 'Hz', amp: 'g', ratio: '1', harmonics: '1' })) {
            metric(indicator + '.' + key, metrics[key], unit);
        }
    }
    return output;
}

// Offline adapter matching the sample Check bearing node, including display precision.
function analyzeVibration(input) {
    const { analyze } = require('node-red-contrib-vibration/lib/diagnose');
    const { roundDeep } = require('node-red-contrib-vibration/lib/input');
    const result = analyze(input.signal.values, input.signal.sampleRateHz, vibrationOptions(input));
    return vibrationOutput(input, roundDeep(result, 3));
}

// Only the rule adapter can supply evidence for the current diagnosis catalog.
function vibrationIndicators(output) {
    if (output.analyzer.id !== analyzer.id || output.status !== 'ok') return {};
    const bearing = {};
    const shaft = {};
    for (const [name, metric] of Object.entries(output.metrics)) {
        const [group, key, extra] = name.split('.');
        if (extra !== undefined || !key) continue;
        if (group === 'shaft') shaft[key] = metric.value;
        if (['BPFO', 'BPFI', 'BSF', 'FTF'].includes(group)) {
            bearing[group] ??= {};
            bearing[group][key] = metric.value;
        }
    }
    return { bearing, shaft };
}

module.exports = { vibrationIndicators, analyzer, vibrationInput, vibrationOptions, vibrationOutput, analyzeVibration };
