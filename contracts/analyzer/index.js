'use strict';

const Ajv = require('ajv');
const standalone = require('ajv/dist/standalone').default;
const ajv = new Ajv({ code: { source: true }, ownProperties: true });
const validateInput = ajv.compile(require('./input.schema.json'));
const validateOutput = ajv.compile(require('./output.schema.json'));

function assertInput(input) {
    if (!validateInput(input)) throw new Error('Analyzer input: ' + JSON.stringify(validateInput.errors));
    const time = Date.parse(input.capturedAt);
    if (!Number.isFinite(time) || new Date(time).toISOString() !== input.capturedAt) {
        throw new Error('Invalid analyzer capture time');
    }
}

function assertOutput(input, output) {
    if (!validateOutput(output)) throw new Error('Analyzer output: ' + JSON.stringify(validateOutput.errors));
    if (output.event !== input.event || output.point !== input.point) throw new Error('Analyzer identity mismatch');
    const units = {
        'speed.rpm': 'rpm', 'shaft.x1': 'mm/s', 'shaft.x2': 'mm/s', 'shaft.x3': 'mm/s', 'shaft.x2_x1': '1'
    };
    const bearing = { freq: 'Hz', amp: 'g', order: '1', ratio: '1', harmonics: '1' };
    for (const [name, metric] of Object.entries(output.metrics)) {
        const [group, key] = name.split('.');
        const expected = ['BPFO', 'BPFI', 'BSF', 'FTF'].includes(group) && Object.hasOwn(bearing, key)
            ? bearing[key] : Object.hasOwn(units, name) ? units[name] : null;
        if (expected && metric.unit !== expected) throw new Error('Expected ' + expected + ' for ' + name);
    }
}

// Keep each adapter isolated so a second analyzer can reuse the same signal.
async function runAnalyzer(input, analyze) {
    assertInput(input);
    const output = await analyze(structuredClone(input));
    assertOutput(input, output);
    return output;
}

// Generate the same validators for importable Node-RED functions without runtime dependencies.
function embeddedValidator(kind) {
    const input = kind === 'input';
    const code = standalone(ajv, input ? validateInput : validateOutput);
    if (code.includes('require(')) throw new Error('Validator needs external code: ' + kind);
    return [
        'const ' + (input ? 'validateInput' : 'validateOutput') + ' = (() => {',
        'const module = { exports: {} };', code, 'return module.exports;', '})();',
        (input ? assertInput : assertOutput).toString()
    ].join('\n');
}

module.exports = { runAnalyzer, assertInput, assertOutput, embeddedValidator };
