'use strict';

const http = require('node:http');
const { once } = require('node:events');
const { sampleEvidence, RequestError, invalid } = require('./service');
const spec = require('./openapi.json');

function parameters(url, allowed) {
    const result = {};
    for (const [key, value] of url.searchParams) {
        if (!allowed.includes(key) || Object.hasOwn(result, key) || !value) {
            invalid('Unexpected, duplicate or empty query parameter');
        }
        result[key] = value;
    }
    return result;
}

function route(service, target) {
    if (!target.startsWith('/') || target.startsWith('//') || target.includes('#') || target.includes('\\')) {
        invalid('Invalid request target');
    }
    const url = new URL(target, 'http://127.0.0.1');
    if (url.pathname === '/v1/events') {
        const events = service.list(parameters(url, ['siteId', 'assetId']));
        return { count: events.length, events };
    }
    const match = /^\/v1\/events\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(url.pathname);
    if (match) {
        let parts;
        try { parts = match.slice(1).map(decodeURIComponent); }
        catch { invalid('Malformed event path'); }
        const [siteId, idOrigin, eventId] = parts;
        return service.get({ siteId, idOrigin, eventId, ...parameters(url, ['reviewAsOf']) });
    }
    parameters(url, []);
    if (url.pathname === '/health') return { status: 'ready', events: service.list().length };
    if (url.pathname === '/openapi.json') return spec;
    if (url.pathname === '/') return { api: spec.info.title, version: spec.info.version,
        data: 'simulated', events: '/v1/events', health: '/health', documentation: '/openapi.json' };
    throw new RequestError(404, 'not_found', 'Unknown resource');
}

function createServer(service) {
    return http.createServer((req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        try {
            if (req.method !== 'GET') {
                res.setHeader('Allow', 'GET');
                throw new RequestError(405, 'method_not_allowed', 'Only GET is supported');
            }
            if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) {
                invalid('Request bodies are not supported');
            }
            res.end(JSON.stringify(route(service, req.url)));
        } catch (error) {
            const known = error instanceof RequestError;
            res.statusCode = known ? error.status : 500;
            res.end(JSON.stringify({ error: known ? { code: error.code, message: error.message } :
                { code: 'internal_error', message: 'Unable to read evidence' } }));
        }
    });
}

async function start(port = 18082) {
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid evidence port');
    const server = createServer(await sampleEvidence());
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
    return server;
}

if (require.main === module) {
    const port = process.env.EVIDENCE_PORT;
    start(port ? Number(port) : undefined).then(server => {
        console.log('Simulated evidence API | http://127.0.0.1:' + server.address().port + '/v1/events');
        for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
    }).catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { createServer, start };
