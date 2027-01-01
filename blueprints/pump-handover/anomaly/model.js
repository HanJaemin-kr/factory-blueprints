'use strict';

const { assertInput } = require('../../../contracts/analyzer');

const analyzer = { id: 'pump-knn-novelty', version: '1.0' };
const features = ['rms', 'crestFactor', 'kurtosis', 'differenceRms'];
const k = 5;

function profile({ point, signal, context, simulated }) {
    return JSON.stringify([point, signal.quantity, signal.unit, signal.sampleRateHz, signal.values.length,
        context.rpm, context.specificationId, context.bpfoOrder, simulated]);
}

function extract(values) {
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    let power = 0, fourth = 0, difference = 0, peak = 0;
    for (let i = 0; i < values.length; i++) {
        const x = values[i] - mean;
        power += x * x;
        fourth += x ** 4;
        peak = Math.max(peak, Math.abs(x));
        if (i) difference += (values[i] - values[i - 1]) ** 2;
    }
    const rms = Math.sqrt(power / values.length);
    const vector = [rms, peak / rms, fourth * values.length / (power ** 2),
        Math.sqrt(difference / (values.length - 1))];
    return vector.every(Number.isFinite) ? vector : null;
}

function standardize(model, vector) {
    return vector.map((value, i) => (value - model.mean[i]) / model.scale[i]);
}

function score(model, vector) {
    const z = standardize(model, vector);
    const distances = model.points.map(row => Math.hypot(...row.map((v, i) => v - z[i])));
    return distances.sort((a, b) => a - b)[model.k - 1];
}

// Fit only on reference signals. The second set selects a threshold without refitting.
function fit(reference, calibration) {
    if (reference.length < k || calibration.length < 20) throw new Error('Insufficient reference or calibration data');
    const seen = new Set();
    const first = reference[0];
    assertInput(first);
    if (first.signal.quantity !== 'acceleration' || first.signal.unit !== 'g' ||
        first.signal.sampleRateHz !== first.signal.values.length || !first.context.rpm ||
        !first.context.specificationId || !first.context.bpfoOrder) throw new Error('Expected one-second pump acceleration in g');
    const scope = profile(first);
    function vector(input) {
        assertInput(input);
        if (profile(input) !== scope) throw new Error('Mixed operating profiles');
        if (seen.has(input.event)) throw new Error('Repeated reference or calibration event');
        seen.add(input.event);
        const v = extract(input.signal.values);
        if (!v) throw new Error('Invalid reference waveform');
        return v;
    }
    const rows = reference.map(vector);
    const mean = features.map((_, i) => rows.reduce((sum, v) => sum + v[i], 0) / rows.length);
    const scale = mean.map((m, i) => Math.sqrt(rows.reduce((sum, v) => sum + (v[i] - m) ** 2, 0) / rows.length));
    if (!scale.every(x => Number.isFinite(x) && x > 0)) throw new Error('Constant or invalid training feature');
    const model = { scope, k, mean, scale };
    model.points = rows.map(row => standardize(model, row));
    const scores = calibration.map(input => score(model, vector(input))).sort((a, b) => a - b);
    model.threshold = scores[Math.ceil(0.95 * scores.length) - 1];
    return model;
}

function createDetector(model) {
    return input => {
        const { schemaVersion, event, point } = input;
        const out = { schemaVersion, event, point, analyzer: { ...analyzer },
            status: 'unavailable', metrics: {}, findings: [], warnings: [] };
        if (profile(input) !== model.scope) {
            out.warnings.push('Operating profile differs from the training data');
            return out;
        }
        const vector = extract(input.signal.values);
        if (!vector) {
            out.warnings.push('Flat or invalid waveform');
            return out;
        }
        const distance = score(model, vector);
        out.status = 'ok';
        features.forEach((name, i) => {
            out.metrics[name] = { value: vector[i], unit: i === 0 || i === 3 ? 'g' : '1' };
        });
        out.metrics.knnDistance = { value: distance, unit: '1' };
        out.metrics.threshold = { value: model.threshold, unit: '1' };
        if (distance > model.threshold) {
            out.findings.push({ fault: 'signal-anomaly', confidence: 'low',
                evidence: model.k + '-NN distance ' + distance.toPrecision(6) + ' exceeds ' + model.threshold.toPrecision(6) });
        }
        return out;
    };
}

module.exports = { fit, createDetector, features, analyzer };
