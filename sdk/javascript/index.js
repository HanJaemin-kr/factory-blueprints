'use strict';

class EvidenceError extends Error {
    constructor(code, status, message) {
        super(message);
        this.name = 'EvidenceError';
        this.code = code;
        this.status = status;
    }
}

function invalid() {
    throw new EvidenceError('invalid_request', 400, 'Check identifiers, origin and reviewAsOf');
}

function verify(ok) {
    if (!ok) throw new EvidenceError('invalid_response', null, 'Inconsistent evidence response');
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value);

function identity(row) {
    if (!validId(row?.siteId) || !validId(row.eventId) || !['publisher', 'receiver'].includes(row.idOrigin)) return null;
    return [row.siteId, row.idOrigin, row.eventId].map(encodeURIComponent);
}

function summary(row) {
    const parts = identity(row);
    verify(parts && row.event === 'urn:factory-blueprints:ref:event:' + parts.join(':') &&
        validId(row.assetId) && validId(row.measurementPointId) && typeof row.simulated === 'boolean' &&
        Number.isFinite(instant(row.capturedAt)));
    return '/v1/events/' + parts.join('/');
}

function instant(value) {
    if (typeof value !== 'string' ||
        !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)) return NaN;
    const ms = Date.parse(value);
    const date = value.slice(0, 10);
    return Number.isFinite(ms) && new Date(date).toISOString().startsWith(date) ? ms : NaN;
}

class EvidenceClient {
    #base;

    constructor({ port = 18082 } = {}) {
        if (!Number.isInteger(port) || port < 1 || port > 65535) invalid();
        this.#base = 'http://127.0.0.1:' + port;
    }

    async #read(path, params = {}) {
        const url = new URL(path, this.#base);
        url.search = new URLSearchParams(params).toString();
        let response;
        try {
            response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
        } catch {
            throw new EvidenceError('evidence_unavailable', null, 'Cannot reach evidence API');
        }
        if (response.status !== 200) {
            await response.body?.cancel();
            if (response.status === 400) invalid();
            if (response.status === 404) throw new EvidenceError('event_not_found', 404, 'Event not found');
            throw new EvidenceError('evidence_unavailable', response.status, 'Evidence API unavailable');
        }
        const data = await response.json().catch(() => verify(false));
        verify(object(data));
        return data;
    }

    async health() {
        const data = await this.#read('/health');
        verify(data.status === 'ready' && Number.isInteger(data.events) && data.events >= 0);
        return data;
    }

    async listEvents(filters = {}) {
        if (!object(filters)) invalid();
        const params = {};
        for (const [key, value] of Object.entries(filters)) {
            if (!['siteId', 'assetId'].includes(key)) invalid();
            if (value === undefined) continue;
            if (!validId(value)) invalid();
            params[key] = value;
        }
        const { events, count } = await this.#read('/v1/events', params);
        verify(Array.isArray(events) && count === events.length);
        for (const row of events) {
            summary(row);
            verify(Object.entries(params).every(([key, value]) => row[key] === value));
        }
        return events;
    }

    async getEvidence(event, options = {}) {
        if (!object(options)) invalid();
        const parts = identity(event);
        const { reviewAsOf } = options;
        if (!parts || Object.keys(options).some(k => k !== 'reviewAsOf') ||
            (reviewAsOf !== undefined && !Number.isFinite(instant(reviewAsOf)))) invalid();
        const path = '/v1/events/' + parts.join('/');
        const record = await this.#read(path, reviewAsOf === undefined ? {} : { reviewAsOf });
        const cutoff = instant(reviewAsOf ?? record.capturedAt);
        verify(summary(record.summary) === path && record.summary.event === record.event &&
            record.summary.capturedAt === record.capturedAt && record.summary.simulated === record.simulated &&
            ['event', 'assetId', 'capturedAt', 'measurementPointId'].every(k => !(k in event) || event[k] === record.summary[k]) &&
            instant(record.reviewAsOf) === cutoff && cutoff >= instant(record.capturedAt) &&
            ['source', 'analysis', 'production', 'stock'].every(k => object(record[k])) &&
            ['site', 'asset', 'part', 'specification', 'diagnosis'].every(k => typeof record[k] === 'string') &&
            Array.isArray(record.peers) && Array.isArray(record.hypotheses) && record.hypotheses.every(h => Array.isArray(h?.reviews) &&
                h.reviews.every(r => instant(r?.completedAt) <= cutoff)));
        return record;
    }
}

module.exports = { EvidenceClient, EvidenceError };
