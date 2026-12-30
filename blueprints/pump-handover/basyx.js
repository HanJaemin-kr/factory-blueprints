'use strict';

// Server configuration belongs to the runtime, never to an incoming message.
function createReader(baseUrl) {
    const base = new URL(baseUrl);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
        throw new Error('Use a BaSyx HTTP(S) base URL without credentials, query or fragment');
    }
    if (!base.pathname.endsWith('/')) base.pathname += '/';

    return async function readResource(collection, id) {
        if (!['shells', 'submodels'].includes(collection) || typeof id !== 'string' || !id) {
            throw new Error('Invalid BaSyx resource');
        }
        const path = collection + '/' + Buffer.from(id).toString('base64url');
        try {
            const response = await fetch(new URL(path, base), {
                headers: { Accept: 'application/json' },
                redirect: 'error',
                signal: AbortSignal.timeout(3000)
            });
            if (!response.ok) {
                await response.body?.cancel();
                throw new Error('HTTP ' + response.status);
            }
            const resource = await response.json();
            if (resource?.id !== id) throw new Error('Unexpected resource ID');
            return resource;
        } catch (err) {
            throw new Error('BaSyx ' + collection + ' lookup failed for ' + id + ': ' + err.message, { cause: err });
        }
    };
}

module.exports = createReader;
