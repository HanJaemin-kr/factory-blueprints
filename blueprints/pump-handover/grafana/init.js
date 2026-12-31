'use strict';

const fs = require('node:fs');
const { randomBytes } = require('node:crypto');

async function api(path, body) {
    const response = await fetch(new URL('/api/v2/' + path, process.env.BLUEPRINT_INFLUX_URL), {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: 'Token ' + process.env.BLUEPRINT_INFLUX_TOKEN, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error('InfluxDB HTTP ' + response.status);
    return response.json();
}

async function init() {
    if (fs.existsSync('.env.grafana')) throw new Error('.env.grafana already exists. Reuse it for this database.');
    const { buckets } = await api('buckets?org=blueprints&name=handover');
    if (buckets.length !== 1) throw new Error('Expected the blueprints handover bucket');
    const { orgID, id } = buckets[0];
    const { token } = await api('authorizations', {
        orgID, description: 'Factory Blueprints local Grafana viewer',
        permissions: [{ action: 'read', resource: { type: 'buckets', id, orgID } }]
    });
    fs.writeFileSync('.env.grafana', [
        'HANDOVER_READ_TOKEN=' + token,
        'GF_SECURITY_ADMIN_PASSWORD=' + randomBytes(32).toString('hex'), ''
    ].join('\n'), { flag: 'wx', mode: 0o600 });
}

init().catch(error => { console.error(error.message); process.exitCode = 1; });
