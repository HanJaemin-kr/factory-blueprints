'use strict';

const http = require('node:http');
const { once } = require('node:events');
const { createAdapter } = require('./index');
const binding = require('./binding.example.json');

function fixtures() {
    const mes = require('../../blueprints/pump-handover/mes.json');
    const erp = require('../../blueprints/pump-handover/erp.json');
    const window = row => ({ snapshotId: row.snapshotId, validFrom: row.start, validTo: row.end });
    return {
        mes: { ...binding.mes, complete: true, ...window(mes),
            runs: mes.runs.filter(r => r.assetIds.includes(binding.assetId))
                .map(({ assetIds, ...run }) => run) },
        erp: { ...binding.erp, complete: true, unit: 'EA', snapshots: erp.snapshots.map(row => {
            const { onHand, reservations } = row.balances.find(b => b.itemId === binding.erp.sku);
            return { ...window(row), onHand, reservations: structuredClone(reservations) };
        }) }
    };
}

async function withDemo(run) {
    const data = fixtures();
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1');
        const key = url.pathname.slice(1);
        if (req.method !== 'GET' || !Object.hasOwn(data, key) || !url.searchParams.has('at') ||
            Object.entries(binding[key]).some(([k, v]) => url.searchParams.get(k) !== v)) {
            res.writeHead(400).end();
            return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(data[key]));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    try {
        return await run(createAdapter({ binding, mes: { url: base + '/mes' }, erp: { url: base + '/erp' } }));
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
}

if (require.main === module) withDemo(async adapter => {
    const results = [];
    for (const capturedAt of ['2026-05-12T17:00:00+09:00', '2026-05-12T08:30:00Z',
        '2026-05-12T09:15:00Z', '2026-05-12T09:45:00Z']) {
        const { siteId, lineId, assetId, specificationId } = binding;
        results.push(await adapter.lookup({ siteId, lineId, assetId, capturedAt }, specificationId));
    }
    console.log(JSON.stringify({ simulated: true, results }, null, 2));
}).catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = { fixtures, withDemo };
