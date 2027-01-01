'use strict';

const { readFileSync } = require('node:fs');
const { schemaVersion, event, point, signal } = JSON.parse(readFileSync(0, 'utf8'));
const peak = signal.values.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
console.log(JSON.stringify({
    schemaVersion, event, point, analyzer: { id: 'sample-peak-js', version: '1.0' },
    status: 'ok', metrics: { peak: { value: peak, unit: signal.unit } },
    findings: [], warnings: ['Peak amplitude only.']
}));
