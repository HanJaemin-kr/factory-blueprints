'use strict';

const { eventPath, RequestError } = require('../../api/evidence/service');
const timestamp = require('../../blueprints/pump-handover/timestamp');

function httpEvidence(port) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid API port');
    const base = 'http://127.0.0.1:' + port;

    async function read(path, params) {
        const url = new URL(path, base);
        url.search = new URLSearchParams(params).toString();
        const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
        if (!response.ok) {
            await response.body?.cancel();
            if (response.status === 400) throw new RequestError(400, 'invalid_request', 'Check event identity and reviewAsOf');
            if (response.status === 404) throw new RequestError(404, 'event_not_found', 'No event for this site, origin and ID');
            throw new Error('Evidence API unavailable');
        }
        return response.json();
    }

    async function list({ siteId, assetId }) {
        const filters = {};
        if (siteId !== undefined) filters.siteId = siteId;
        if (assetId !== undefined) filters.assetId = assetId;
        const { events, count } = await read('/v1/events', filters);
        if (!Array.isArray(events) || count !== events.length || events.some(row =>
            (siteId && row.siteId !== siteId) || (assetId && row.assetId !== assetId))) {
            throw new Error('Unexpected event list');
        }
        return events;
    }

    async function get(identity) {
        const { reviewAsOf } = identity;
        const path = eventPath(identity);
        const result = await read(path, reviewAsOf === undefined ? {} : { reviewAsOf });
        const cutoff = timestamp(reviewAsOf ?? result.capturedAt, 'review');
        if (eventPath(result.summary) !== path || result.summary.event !== result.event ||
            result.summary.capturedAt !== result.capturedAt || timestamp(result.reviewAsOf, 'review') !== cutoff ||
            cutoff < timestamp(result.capturedAt, 'capture') ||
            result.hypotheses.some(h => h.reviews.some(r => timestamp(r.completedAt, 'review') > cutoff))) {
            throw new Error('Unexpected event or review window');
        }
        return result;
    }

    return { list, get };
}

module.exports = httpEvidence;
