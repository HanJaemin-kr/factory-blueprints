'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { load, validate, browserData } = require('../catalog');
const { search, command } = require('../catalog/search');
const rows = load();
const ids = options => search(rows, options).map(r => r.id);

test('browser catalog is current and every manifest has a runnable script and guide', () => {
    assert.equal(readFileSync(require.resolve('../catalog/data.js'), 'utf8'), browserData(rows),
        'Run npm run catalog:build and commit catalog/data.js');
    assert.ok(ids({ kind: 'blueprint' }).includes('pump-handover'));
    assert.equal(command(rows.find(r => r.id === 'pump-handover')), 'npm start');
    assert.ok(rows.every(r => command(r).startsWith('npm ')));
});

test('query combines Korean and English terms, type and topic without acronym collisions', () => {
    assert.ok(ids({ query: '펌프 ｍＥｓ', category: 'operations' }).includes('mes-lot'));
    assert.ok(ids({ query: '지식그래프', kind: 'example' }).includes('graph'));
    assert.ok(ids({ query: 'NodeRED', kind: 'blueprint' }).includes('pump-handover'));
    assert.ok(!ids({ query: 'ai' }).includes('cmms-orders'));
    assert.ok(!ids({ query: 'mes' }).includes('analyzer'));
    assert.deepEqual(ids({ query: 'no-such-blueprint-9999' }), []);
});

test('reject bad metadata, unknown scripts, unsafe paths and duplicate ids', () => {
    const sample = rows[0];
    for (const change of [{ title: { ko: '제목' } }, { script: 'unknown:fake' }, { doc: '../README.md' },
        { doc: 'https://example.com' }, { doc: 'does-not-exist.md' }, { tags: [] },
        { category: 'toString' }, { kind: 'planned' }]) {
        assert.throws(() => validate([{ ...sample, ...change }]), /invalid/);
    }
    assert.throws(() => validate([sample, sample]), /duplicate/);
});

test('CLI emits the same filtered JSON as the browser search', () => {
    const output = execFileSync(process.execPath, [require.resolve('../catalog'), 'ERP', '--category', 'operations',
        '--lang', 'en', '--json'], { encoding: 'utf8' });
    assert.deepEqual(JSON.parse(output), search(rows, { query: 'ERP', category: 'operations' }));
});
