'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { InfluxDB } = require('@influxdata/influxdb-client');
const dashboard = require('../blueprints/pump-handover/grafana/handover.json');
const site = require('../blueprints/pump-handover/site.json');

const channels = Object.entries(site.points).flatMap(([asset, points]) =>
    Object.keys(points).map(id => asset + ' / ' + id));

test('dashboard scopes each panel to the configured site, selected point and capture interval', () => {
    assert.ok(channels.includes(dashboard.templating.list[0].current.value));
    for (const panel of dashboard.panels) {
        assert.equal(panel.datasource.uid, 'handover-flux');
        const q = panel.targets[0].query;
        assert.ok(q.includes('r.site == "' + site.siteId + '"'));
        assert.ok(q.includes('$channel'));
        assert.ok(q.includes('range(start: v.timeRangeStart, stop: v.timeRangeStop)'));
    }
});

if (process.env.HANDOVER_READ_TOKEN) {
    const query = new InfluxDB({
        url: 'http://127.0.0.1:18086', token: process.env.HANDOVER_READ_TOKEN
    }).getQueryApi('blueprints');

    function run(panel, channel, transform = x => x) {
        const flux = dashboard.panels.find(p => p.id === panel).targets[0].query
            .replace('v.timeRangeStart', dashboard.time.from).replace('v.timeRangeStop', dashboard.time.to)
            .replace('$channel', channel);
        return query.collectRows(transform(flux));
    }

    test('empty maintenance history leaves the report visible', async () => {
        const rows = await run(7, channels[0], q => q.replace('x = json.parse(data: bytes(v: r._value))',
            'x = json.parse(data: bytes(v: "{\\"lastService\\":null,\\"findings\\":[],\\"bearing\\":{\\"model\\":\\"A\\"},\\"measurement\\":{\\"componentId\\":\\"Fit01\\"}}"))'));
        assert.equal(rows[0].Order, '—');
        assert.equal(rows[0].Serviced, '—');
    });

    for (const channel of channels) {
        test('seeded Grafana panels agree for ' + channel, async () => {
            const [reports, findings, gaps, frequency, trend, coverage, evidence, source] =
                await Promise.all(dashboard.panels.map(p => run(p.id, channel)));
            assert.equal(reports[0]._value, 10);
            assert.equal(gaps[0]._value, 2);
            assert.equal(findings[0]._value, 7);
            assert.deepEqual(coverage.map(row => row._value), [1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1]);
            assert.equal(trend.length, 12);
            assert.ok(trend[5]._value == null && trend[6]._value == null);
            assert.equal(source.length, 10);
            assert.equal(evidence.length, 10);
            for (const row of source) {
                const report = JSON.parse(row.Report);
                const entry = evidence.find(e => e.Event === row.Event);
                assert.equal(report.assetId + ' / ' + report.measurement.measurementPointId, channel);
                assert.equal(entry.Order, report.lastService.workOrder);
                assert.equal(entry.Finding, report.findings[0]?.fault || 'None');
                assert.equal(frequency[0]._value, report.bpfoHz);
            }
        });
    }
}
