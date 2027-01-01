'use strict';

const { buildGraph, frames, query } = require('../../knowledge/graph');
const { replayFrames } = require('../../blueprints/pump-handover/offline');
const timestamp = require('../../blueprints/pump-handover/timestamp');
const { reference } = require('../../knowledge/core');
const terms = require('../../knowledge/core.json');

class RequestError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

function invalid(message) {
    throw new RequestError(400, 'invalid_request', message);
}

function identifier(value) {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value)) {
        invalid('Expected a valid identifier');
    }
    return value;
}

function eventPath({ siteId, idOrigin, eventId }) {
    return '/v1/events/' + [siteId, idOrigin, eventId].map(encodeURIComponent).join('/');
}

// Keep only capture-time metadata. Later inspections come exclusively from the cutoff-aware query.
async function createEvidence(reports) {
    const graph = await buildGraph(reports);
    const entries = new Map();
    for (const report of reports) {
        const { measurement, semantics, analyzerResult, maintenance, maintenanceTrace } = report;
        const { siteId, assetId, measurementPointId, idOrigin, eventId, capturedAt, simulated } = measurement;
        const event = reference(terms, 'event', measurement);
        if (event !== semantics.refs.event || analyzerResult.event !== event ||
            analyzerResult.point !== semantics.refs.point) throw new Error('Inconsistent evidence identity');
        const summary = { siteId, assetId, measurementPointId, idOrigin, eventId, capturedAt, simulated,
            event, href: eventPath(measurement) };
        const analysis = { id: report.diagnosis.analysis.id, analyzer: analyzerResult.analyzer,
            status: analyzerResult.status, metrics: analyzerResult.metrics, warnings: analyzerResult.warnings };
        const source = { point: semantics.refs.point, installation: semantics.refs.installation,
            bearingSource: report.bearingSource, cmmsSnapshot: maintenance.snapshotId,
            ordersAtCapture: maintenanceTrace.orders };
        entries.set(event, structuredClone({ summary, analysis, source }));
    }
    const ordered = [...entries.values()].map(e => e.summary)
        .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt) || a.event.localeCompare(b.event));

    function list({ siteId, assetId } = {}) {
        if (siteId !== undefined) identifier(siteId);
        if (assetId !== undefined) identifier(assetId);
        return structuredClone(ordered.filter(row => (siteId === undefined || row.siteId === siteId) &&
            (assetId === undefined || row.assetId === assetId)));
    }

    function get({ siteId, idOrigin, eventId, reviewAsOf }) {
        identifier(siteId);
        identifier(eventId);
        if (!['publisher', 'receiver'].includes(idOrigin)) invalid('Invalid event origin');
        const event = reference(terms, 'event', { siteId, idOrigin, eventId });
        const entry = entries.get(event);
        if (!entry) throw new RequestError(404, 'event_not_found', 'No event for this site, origin and ID');
        if (reviewAsOf !== undefined) {
            let cutoff;
            try { cutoff = timestamp(reviewAsOf, 'review'); }
            catch { invalid('Expected reviewAsOf with a valid date, time and UTC offset'); }
            if (cutoff < Date.parse(entry.summary.capturedAt)) invalid('Review time precedes capture');
        }
        return { ...query(graph, event, reviewAsOf), ...structuredClone(entry) };
    }

    return { list, get };
}

async function sampleEvidence() {
    return createEvidence(await replayFrames(frames));
}

module.exports = { createEvidence, sampleEvidence, RequestError, invalid, eventPath };
