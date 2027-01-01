'use strict';

const limit = 1024 * 1024;

class AdapterError extends Error {
    constructor(system, code, status) {
        super(system + ': ' + code + (status ? ' (HTTP ' + status + ')' : ''));
        this.name = 'AdapterError';
        this.system = system;
        this.code = code;
        this.status = status;
    }
}

// Only operator configuration determines the origin. Never follow a response link.
function reader(system, options = {}) {
    const { url, token, timeoutMs = 5000 } = options;
    let endpoint;
    try { endpoint = new URL(url); }
    catch { throw new AdapterError(system, 'invalid_endpoint'); }
    const local = endpoint.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(endpoint.hostname);
    if ((!local && endpoint.protocol !== 'https:') || endpoint.username || endpoint.password ||
        endpoint.search || endpoint.hash || !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000) {
        throw new AdapterError(system, 'invalid_configuration');
    }
    const headers = { Accept: 'application/json' };
    if (token !== undefined) {
        if (typeof token !== 'string' || !/^[\x21-\x7e]+$/.test(token)) throw new AdapterError(system, 'invalid_token');
        headers.Authorization = 'Bearer ' + token;
    }

    return async params => {
        const target = new URL(endpoint);
        target.search = new URLSearchParams(params).toString();
        const signal = AbortSignal.timeout(timeoutMs);
        let response;
        try {
            response = await fetch(target, { method: 'GET', headers, signal, redirect: 'manual', cache: 'no-store' });
            if (response.status !== 200) throw new AdapterError(system, 'http_error', response.status);
            if (!/^application\/(?:[\w.-]+\+)?json\s*(?:;|$)/i.test(response.headers.get('content-type') ?? '')) {
                throw new AdapterError(system, 'expected_json');
            }
            if (Number(response.headers.get('content-length')) > limit) throw new AdapterError(system, 'too_large');
            const chunks = [];
            let bytes = 0;
            for await (const chunk of response.body) {
                bytes += chunk.length;
                if (bytes > limit) throw new AdapterError(system, 'too_large');
                chunks.push(chunk);
            }
            try {
                return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
            } catch {
                throw new AdapterError(system, 'invalid_json');
            }
        } catch (err) {
            if (err instanceof AdapterError) throw err;
            throw new AdapterError(system, signal.aborted ? 'timeout' : 'connection_failed');
        } finally {
            if (response?.body && !response.body.locked) await response.body.cancel().catch(() => {});
        }
    };
}

module.exports = { reader, AdapterError };
