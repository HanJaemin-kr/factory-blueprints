'use strict';

const { parseArgs } = require('node:util');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { applyMapping } = require('./mapping');
const { externalAnalyzer, checkAnalyzer } = require('./analyzer');

async function check({ mapping, analyzer }) {
    const checks = [];
    async function run(kind, file, action) {
        try {
            checks.push({ kind, file, passed: true, ...await action() });
        } catch (error) {
            checks.push({ kind, file, passed: false, error: error.message });
        }
    }
    if (mapping !== undefined) await run('mapping', mapping, () => {
        const data = JSON.parse(readFileSync(mapping, 'utf8').replace(/^\uFEFF/, ''));
        applyMapping(data);
        return { aliases: data.aliases };
    });
    if (analyzer !== undefined) await run('analyzer', analyzer, () => checkAnalyzer(externalAnalyzer(analyzer)));
    if (!checks.length) throw new Error('Select --mapping FILE or --analyzer FILE');
    return { passed: checks.every(row => row.passed), checks };
}

async function main(args) {
    const { values } = parseArgs({ args, options: {
        mapping: { type: 'string' }, analyzer: { type: 'string' }, json: { type: 'boolean' }
    } });
    if (values.mapping === undefined && values.analyzer === undefined) {
        values.mapping = join(__dirname, 'examples/aliases.json');
        values.analyzer = join(__dirname, 'examples/peak.js');
    }
    const report = await check(values);
    if (values.json) console.log(JSON.stringify(report, null, 2));
    else for (const row of report.checks) {
        console.log(row.passed ? 'PASS' : 'FAIL', row.kind, row.file);
        if (!row.passed) console.error(row.error);
        else if (row.aliases) console.table(row.aliases);
        else {
            console.log(row.analyzer.id, row.analyzer.version);
            console.table(row.scenarios.map(s => ({ ...s, metrics: JSON.stringify(s.metrics) })));
        }
    }
    if (!report.passed) process.exitCode = 1;
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 2;
});

module.exports = { check, applyMapping, externalAnalyzer, checkAnalyzer };
