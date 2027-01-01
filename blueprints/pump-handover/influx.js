'use strict';

const { createHash, randomBytes } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const { InfluxDB, Point, flux } = require('@influxdata/influxdb-client');

function createStore(env = process.env) {
    const url = env.BLUEPRINT_INFLUX_URL;
    const token = env.BLUEPRINT_INFLUX_TOKEN;
    if (!url || !token) throw new Error('Set BLUEPRINT_INFLUX_URL and BLUEPRINT_INFLUX_TOKEN');
    const client = new InfluxDB({ url, token, timeout: 5000 });
    const query = client.getQueryApi('blueprints');
    const bucket = 'handover';
    // Include historical fixtures and future-dated captures, independently of arrival time.
    const source = 'from(bucket: "handover") |> range(start: 1970-01-01T00:00:00Z, stop: 2262-01-01T00:00:00Z)' +
        ' |> filter(fn: (r) => r._measurement == "vibration")';

    async function save(report, content) {
        const m = report.measurement;
        const at = Date.parse(m.capturedAt);
        if (!(at >= 0 && at < Date.UTC(2262, 0))) throw new Error('Capture outside storage range');
        if (m.idOrigin === 'publisher' && !content) throw new Error('Missing normalized frame');
        const digest = createHash('sha256').update(content || JSON.stringify(m)).digest('hex');
        const match = flux
            ` |> filter(fn: (r) => r._field == "digest" and r.site == ${m.siteId} and r.origin == ${m.idOrigin} and r.event == ${m.eventId})`;
        const rows = await query.collectRows(source + match.toString());
        if (rows.length) {
            if (rows.length !== 1 || rows[0]._value !== digest) throw new Error('Conflicting event ID: ' + m.eventId);
            return false;
        }

        const point = new Point('vibration')
            .tag('site', m.siteId).tag('asset', m.assetId).tag('position', m.measurementPointId)
            .tag('origin', m.idOrigin).tag('event', m.eventId)
            .stringField('digest', digest).stringField('report', JSON.stringify(report))
            .floatField('rpm', m.rpm).booleanField('simulated', m.simulated)
            .timestamp(new Date(at));
        for (const field of ['bpfoHz', 'bpfoRatio']) {
            if (Number.isFinite(report[field])) point.floatField(field, report[field]);
        }
        const writer = client.getWriteApi('blueprints', bucket, 'ms', { maxRetries: 0 });
        writer.writePoint(point);
        await writer.close();
        return true;
    }

    // One writer per demo bucket. Serialize the read/check/write across concurrent deliveries.
    let tail = Promise.resolve();
    return {
        store(report, content) {
            const result = tail.then(() => save(report, content));
            tail = result.catch(() => {});
            return result;
        },
        async recent(site, asset) {
            const filter = flux` |> filter(fn: (r) => r._field == "report" and r.site == ${site} and r.asset == ${asset})`;
            const rows = await query.collectRows(source + filter.toString() +
                ' |> group() |> sort(columns: ["_time", "event"], desc: true) |> limit(n: 20)');
            return rows.map(row => JSON.parse(row._value));
        }
    };
}

if (require.main === module) {
    if (process.argv[2] === 'init') {
        const secret = () => randomBytes(32).toString('hex');
        writeFileSync('.env.influx', [
            'BLUEPRINT_INFLUX_URL=http://127.0.0.1:18086',
            'BLUEPRINT_INFLUX_TOKEN=' + secret(),
            'BLUEPRINT_INFLUX_PASSWORD=' + secret(), ''
        ].join('\n'), { flag: 'wx', mode: 0o600 });
    } else {
        createStore().recent(process.argv[3] || require('./site.json').siteId, process.argv[2] || 'pump-01')
            .then(rows => console.log(JSON.stringify(rows, null, 2)))
            .catch(error => { console.error(error.message); process.exitCode = 1; });
    }
}

module.exports = createStore;
