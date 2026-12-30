'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const createReader = require('../blueprints/pump-handover/basyx');
const resolveBearing = require('../blueprints/pump-handover/bearing');
const sample = require('../blueprints/pump-handover/aas.json');

test('BaSyx reads exactly the active specification and never falls back to local data', async t => {
    const data = structuredClone(sample);
    const spec = data.submodels.find(s => s.idShort === 'BearingA');
    spec.submodelElements[0].value = '3.9';
    const requests = [];
    const server = http.createServer((req, res) => {
        requests.push(req.method + ' ' + req.url);
        const [, , collection, encoded] = req.url.split('/');
        const items = collection === 'shells' ? data.assetAdministrationShells : data.submodels;
        const item = items.find(x => Buffer.from(x.id).toString('base64url') === encoded);
        res.writeHead(item ? 200 : 404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(item || {}));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => { if (server.listening) server.close(); });
    const read = createReader('http://127.0.0.1:' + server.address().port + '/aas');
    const run = () => resolveBearing(read, 'pump-01', '2026-05-12T08:00:00Z');
    assert.equal((await run()).bpfo, 3.9);
    assert.deepEqual(requests, ['shell:pump-01', 'installations:pump-01', 'bearing:A'].map((suffix, i) =>
        'GET /aas/' + (i ? 'submodels/' : 'shells/') + Buffer.from('urn:factory-blueprints:' + suffix).toString('base64url')));
    data.submodels.splice(data.submodels.indexOf(spec), 1);
    await assert.rejects(run, /BaSyx submodels lookup failed.*HTTP 404/);
    server.close();
    await assert.rejects(run, /BaSyx shells lookup failed/);
});
