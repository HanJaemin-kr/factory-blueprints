'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { profiles, mapInput } = require('../blueprints/pump-handover/sites');
const { rms, exampleInput } = require('../contracts/analyzer/demo');
const { applyMapping, checkAnalyzer, externalAnalyzer, check } = require('.');
const mapping = require('./examples/aliases.json');

test('same local code resolves independently at each site without changing defaults', () => {
    const original = structuredClone(profiles);
    const extended = applyMapping(mapping).map(p => p.site);
    for (const alias of mapping.aliases) {
        const result = mapInput(extended, alias.siteId, alias.code);
        assert.equal(result.assetId, alias.assetId);
        assert.equal(result.aasId, alias.aasId);
    }
    assert.equal(mapInput(extended, 'factory-02', 'B-P07').assetId, 'pump-01');
    assert.deepEqual(profiles, original);
});

test('a new alias resolves the correct evidence through the JS SDK', { timeout: 30000 }, async t => {
    const { start } = require('../api/evidence');
    const { EvidenceClient } = require('../sdk/javascript');
    const server = await start(0);
    t.after(() => server.close());
    const client = new EvidenceClient({ port: server.address().port });
    const sites = applyMapping(mapping).map(entry => entry.site);
    const { site, assetId } = mapInput(sites, 'factory-02', 'LOCAL-P7');
    const rows = await client.listEvents({ siteId: site.siteId, assetId });
    assert.deepEqual(rows.map(row => row.eventId), ['west']);
    const result = await client.getEvidence(rows[0]);
    assert.equal(result.summary.measurementPointId, mapping.aliases[1].measurementPointId);
    assert.equal(result.stock.available, 4);
});

test('reject incompatible schema, shadowed codes and invalid site, asset, point or AAS', () => {
    assert.throws(() => applyMapping({ ...mapping, schemaVersion: '2.0' }), /constant/);
    assert.throws(() => applyMapping({ ...mapping, aliases: [] }), /fewer/);
    assert.throws(() => applyMapping({ ...mapping, aliases: [...mapping.aliases, mapping.aliases[0]] }), /duplicate/);
    for (const [change, message] of [
        [{ code: 'pump-01' }, /shadowed/], [{ code: 'P-101' }, /duplicate/],
        [{ siteId: 'missing' }, /unknown site/], [{ assetId: 'P-101' }, /canonical/],
        [{ measurementPointId: 'motor-de-radial' }, /point mismatch/],
        [{ aasId: 'factory-02-pump-01' }, /AAS mismatch/]
    ]) {
        const invalid = structuredClone(mapping);
        Object.assign(invalid.aliases[0], change);
        assert.throws(() => applyMapping(invalid), message);
    }
});

test('standalone Python and JS modules agree with raw samples on both signals', async () => {
    const reports = [];
    for (const ext of ['js', 'py']) {
        const result = await checkAnalyzer(externalAnalyzer(join(__dirname, 'examples/peak.' + ext)));
        reports.push(result.scenarios);
    }
    assert.deepEqual(reports[0], reports[1]);
    for (const row of reports[0]) {
        const { signal } = await exampleInput(row.scenario);
        assert.deepEqual(row.metrics.peak, { value: Math.max(...signal.values.map(Math.abs)), unit: signal.unit });
    }
});

test('check versions, identity, units and failure semantics', async () => {
    const broken = changes => input => ({ ...rms(input), ...changes });
    await assert.rejects(checkAnalyzer(broken({ schemaVersion: '2.0' })), /Analyzer output/);
    await assert.rejects(checkAnalyzer(broken({ point: 'other' })), /identity mismatch/);
    await assert.rejects(checkAnalyzer(broken({ metrics: { 'BPFO.freq': { value: 90, unit: 'g' } } })), /Expected Hz/);
    await assert.rejects(checkAnalyzer(broken({ metrics: {} })), /needs a metric/);
    await assert.rejects(checkAnalyzer(broken({ status: 'unavailable', metrics: {} })), /both samples/);
    await assert.rejects(checkAnalyzer(broken({ status: 'unavailable', warnings: [] })), /Analyzer output/);
    await assert.rejects(checkAnalyzer(input => {
        const out = rms(input);
        out.analyzer.version = input.event;
        return out;
    }), /identity changed/);
    await assert.rejects(checkAnalyzer(input => {
        const out = rms(input);
        if (input.event.endsWith('impacts')) out.metrics.rms.unit = 'm';
        return out;
    }), /Unit changed/);
    const mixed = await checkAnalyzer(input => input.event.endsWith('impacts') ? rms(input) :
        broken({ status: 'unavailable', metrics: {} })(input));
    assert.deepEqual(mixed.scenarios.map(s => s.status), ['unavailable', 'ok']);
});

test('a failed external process, invalid stdout and timeout fail without masking the mapping verdict', async t => {
    const dir = mkdtempSync(join(tmpdir(), 'fb modules '));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'test module.cjs');
    writeFileSync(file, "console.log('not JSON')");
    await assert.rejects(promisify(execFile)(process.execPath, [__dirname, '--json', '--mapping',
        join(__dirname, 'examples/aliases.json'), '--analyzer', file]), error => {
        assert.equal(error.code, 1);
        const report = JSON.parse(error.stdout);
        assert.deepEqual(report.checks.map(c => c.passed), [true, false]);
        assert.match(report.checks[1].error, /JSON document/);
        return true;
    });
    writeFileSync(file, 'process.exit(3)');
    const failed = await check({ analyzer: file });
    assert.equal(failed.passed, false);
    assert.match(failed.checks[0].error, /process failed/);
    writeFileSync(file, 'setInterval(() => {}, 1000)');
    await assert.rejects(externalAnalyzer(file, { timeout: 300 })({}), /timed out/);
});
