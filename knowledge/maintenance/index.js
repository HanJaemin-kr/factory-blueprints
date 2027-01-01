'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Parser, Store } = require('n3');
const terms = require('../core.json');
const { reference } = require('../core');
const { compile, lookup } = require('../equipment');
const { compileModes, classifyFindings } = require('../failure');
const { profiles } = require('../../blueprints/pump-handover/sites');
const timestamp = require('../../blueprints/pump-handover/timestamp');

function compileMaintenance(snapshots = profiles.map(p => p.cmms),
    source = fs.readFileSync(path.join(__dirname, 'maintenance.ttl'), 'utf8')) {
    const graph = new Store(new Parser().parse(source));
    const mt = 'urn:factory-blueprints:maintenance:';
    const type = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
    const equipment = compile();
    const modes = compileModes();
    const rows = [];
    const reviewed = new Set();
    function resolve(kind, code) {
        const matches = graph.getSubjects(type, mt + kind, null).filter(subject => {
            const values = graph.getObjects(subject, mt + 'code', null);
            return subject.termType === 'NamedNode' && values.length === 1 &&
                values[0].termType === 'Literal' && values[0].value === code;
        });
        if (matches.length !== 1) throw new Error('Unknown or ambiguous ' + kind + ': ' + code);
        return matches[0].value;
    }
    for (const { siteId, snapshotId, orders } of snapshots) {
        for (const order of orders) {
            const { assetId, workOrder, actionCode, review, completedAt } = order;
            const id = terms.namespace + 'work-order:' + [siteId, workOrder].map(encodeURIComponent).join(':');
            if (rows.some(r => r.id === id)) throw new Error('Duplicate work order: ' + id);
            const row = { id, siteId, snapshotId, assetId, workOrder, requests: resolve('ActionType', actionCode) };
            rows.push(row);
            if (!review && !order.replacement) continue;
            const time = value => timestamp(value, 'maintenance');
            if (!completedAt || order.cancelledAt || time(order.openedAt) > time(order.startedAt) ||
                time(order.startedAt) > time(completedAt)) throw new Error('Invalid completion: ' + id);
            row.completedAt = completedAt;
            if (order.replacement) {
                const { point, removedPart, installedPart } = order.replacement;
                const boundary = time(completedAt);
                const before = lookup(equipment, siteId, assetId, point, new Date(boundary - 1).toISOString());
                const after = lookup(equipment, siteId, assetId, point, completedAt);
                const instant = new Date(boundary).toISOString();
                if (actionCode !== 'replace' || (order.point && order.point !== point) ||
                    before.removedAt !== instant || after.installedAt !== instant || before.part === after.part ||
                    !removedPart || !before.part.endsWith(':' + encodeURIComponent(removedPart)) ||
                    !installedPart || !after.part.endsWith(':' + encodeURIComponent(installedPart))) {
                    throw new Error('Invalid replacement: ' + id);
                }
                row.point = point;
                row.removedPart = before.part;
                row.installedPart = after.part;
            }
            if (!review) continue;

            const { point, eventId, capturedAt, findingIndex, fault, target, outcome, note } = review;
            if (time(capturedAt) > time(order.openedAt) || (row.point && row.point !== point) ||
                (order.point && order.point !== point) || !Number.isSafeInteger(findingIndex) || findingIndex < 0 ||
                typeof note !== 'string' || !note.trim()) throw new Error('Invalid review: ' + id);
            const before = lookup(equipment, siteId, assetId, point, capturedAt);
            const [candidate] = classifyFindings(modes, before, [{ fault }]);
            const expected = candidate.scope === 'part' ? before.part : before.asset;
            if (candidate.status !== 'candidate' || !target || (row.removedPart && row.removedPart !== expected) ||
                !expected.endsWith(':' + encodeURIComponent(target))) throw new Error('Invalid review target: ' + id);

            const event = reference(terms, 'event', { siteId, idOrigin: 'publisher', eventId });
            const reviews = event + ':analysis:hypothesis:' + findingIndex;
            if (reviewed.has(reviews)) throw new Error('Duplicate hypothesis review: ' + reviews);
            reviewed.add(reviews);
            row.point = point;
            row.review = { id: id + ':review', reviews, mode: candidate.mode, target: expected,
                outcome: resolve('Outcome', outcome), note };
        }
    }
    return rows;
}

// Project only the CMMS transitions already visible at measurement time.
function traceMaintenance(rows, report) {
    const { maintenance, measurement } = report;
    const orders = [];
    const actions = [];
    const reviews = [];
    const result = { asOf: measurement.capturedAt, orders, actions, reviews };
    if (!maintenance) return result;
    function add(order, status) {
        const row = rows.find(r => r.siteId === measurement.siteId && r.snapshotId === maintenance.snapshotId &&
            r.assetId === measurement.assetId && r.workOrder === order.workOrder);
        if (!row) return;
        orders.push({ id: row.id, workOrder: order.workOrder, requests: row.requests, status });
        if (status !== 'completed') return;
        const action = { id: row.id + ':action', fulfills: row.id, completedAt: order.completedAt };
        actions.push(action);
        if (row.point !== measurement.measurementPointId || row.completedAt !== order.completedAt) return;
        if (row.removedPart) {
            action.removedPart = row.removedPart;
            action.installedPart = row.installedPart;
        }
        if (row.review) {
            action.records = row.review.id;
            reviews.push({ ...row.review });
        }
    }
    for (const order of maintenance.openOrders) add(order, order.status);
    for (const order of maintenance.cancelled) add(order, 'cancelled');
    for (const order of maintenance.completed) add(order, 'completed');
    return result;
}

module.exports = { compileMaintenance, traceMaintenance };
