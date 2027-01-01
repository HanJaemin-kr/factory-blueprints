'use strict';

const { DataFactory, Writer } = require('n3');
const { buildDataset, validateDataset } = require('../shacl');
const { namedNode, literal } = DataFactory;
const prefix = 'urn:factory-blueprints:';
const ns = {
    eq: prefix + 'equipment:', dx: prefix + 'diagnosis:', mt: prefix + 'maintenance:',
    pm: prefix + 'production:', kg: prefix + 'graph:', check: prefix + 'check:',
    xsd: 'http://www.w3.org/2001/XMLSchema#', rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
};

function addReport(graph, report) {
    const { eq, dx, mt, pm, kg, check, xsd, rdf } = ns;
    const { measurement, semantics: { refs }, diagnosis, productionTrace: production, maintenanceTrace } = report;
    const event = refs.event;
    const link = (s, p, o) => graph.addQuad(namedNode(s), namedNode(p), namedNode(o));
    const type = (id, kind) => link(id, rdf + 'type', kind);
    function value(s, p, v, datatype) {
        if (v != null) graph.addQuad(namedNode(s), namedNode(p), literal(String(v), datatype && namedNode(xsd + datatype)));
    }
    if (graph.countQuads(event, rdf + 'type', dx + 'Observation', null)) throw new Error('Duplicate event: ' + event);
    if (report.equipment.status !== 'matched' || !report.equipment.part ||
        diagnosis.analysis.analyzes !== event || production.observation !== event ||
        !graph.countQuads(refs.installation, eq + 'component', report.equipment.part, null)) {
        throw new Error('Inconsistent observation: ' + event);
    }
    type(event, dx + 'Observation');
    link(event, check + 'point', refs.point);
    link(event, check + 'installation', refs.installation);
    value(event, check + 'unit', measurement.accelerationUnit);
    value(event, kg + 'capturedAt', measurement.capturedAt, 'dateTime');
    value(event, kg + 'simulated', measurement.simulated, 'boolean');
    value(event, kg + 'productionStatus', production.productionStatus);
    value(event, kg + 'inventoryStatus', production.inventoryStatus);
    value(event, kg + 'diagnosisStatus', diagnosis.status);
    value(event, kg + 'mesSnapshot', production.mesSnapshot);
    type(diagnosis.analysis.id, dx + 'Analysis');
    link(diagnosis.analysis.id, dx + 'analyzes', event);
    value(diagnosis.analysis.id, kg + 'analyzer', diagnosis.analysis.analyzer);
    value(diagnosis.analysis.id, kg + 'configuredVersion', diagnosis.analysis.configuredVersion);
    for (const e of diagnosis.evidence) {
        type(e.id, dx + 'Evidence');
        link(e.id, dx + 'generatedBy', e.generatedBy);
        link(e.id, dx + 'appliesRule', e.appliesRule);
        value(e.id, kg + 'text', e.text);
    }
    for (const h of diagnosis.hypotheses) {
        type(h.id, dx + 'Hypothesis');
        for (const key of ['mode', 'target', 'supportedBy']) link(h.id, dx + key, h[key]);
        value(h.id, dx + 'confidence', h.confidence);
        value(h.id, kg + 'status', h.status);
    }
    function addRun(run, relation) {
        link(event, pm + relation, run.id);
        type(run.id, pm + 'Run');
        type(run.order, pm + 'ProductionOrder');
        type(run.lot, pm + 'Lot');
        for (const field of ['order', 'lot', 'usesAsset']) link(run.id, pm + field, run[field]);
        for (const field of ['start', 'end']) value(run.id, kg + field, run[field], 'dateTime');
    }
    if (production.matchedRun) addRun(production.matchedRun, 'matchedRun');
    for (const run of production.candidateRuns) addRun(run, 'candidateRun');
    const b = production.balance;
    if (b) {
        link(event, pm + 'observedBalance', b.id);
        type(b.warehouse, pm + 'Warehouse');
        link(b.id, pm + 'warehouse', b.warehouse);
        value(b.id, kg + 'snapshot', b.snapshotId);
        for (const key of ['onHand', 'reserved', 'available']) value(b.id, pm + key, b[key], 'nonNegativeInteger');
        for (const r of b.reservations) {
            type(r.id, pm + 'Reservation');
            link(b.id, pm + 'reservation', r.id);
            value(r.id, pm + 'quantity', r.quantity, 'nonNegativeInteger');
        }
    }
    for (const order of maintenanceTrace.orders) {
        type(order.id, mt + 'WorkOrder');
        link(order.id, mt + 'requests', order.requests);
        link(event, kg + 'visibleOrder', order.id);
    }
    for (const action of maintenanceTrace.actions) {
        type(action.id, mt + 'Action');
        value(action.id, kg + 'completedAt', action.completedAt, 'dateTime');
        for (const key of ['fulfills', 'records', 'installedPart', 'removedPart']) {
            if (action[key]) link(action.id, mt + key, action[key]);
        }
        if (action.installedPart) link(action.installedPart, pm + 'installedBy', action.id);
    }
    for (const review of maintenanceTrace.reviews) {
        type(review.id, mt + 'Review');
        link(review.id, mt + 'reviews', review.reviews);
        link(review.id, mt + 'outcome', review.outcome);
        link(review.id, kg + 'reviewedMode', review.mode);
        link(review.id, kg + 'reviewedTarget', review.target);
        value(review.id, kg + 'text', review.note);
    }
}

async function buildGraph(reports) {
    const graph = buildDataset({ examples: { measurement: null } });
    for (const report of reports) addReport(graph, report);
    const result = await validateDataset(graph, { graph: true });
    if (!result.conforms) throw new Error('SHACL: ' + JSON.stringify(result.issues));
    return graph;
}

function turtle(graph) {
    const writer = new Writer({ prefixes: ns });
    writer.addQuads(graph.getQuads(null, null, null, null));
    return new Promise((resolve, reject) => writer.end((err, text) => err ? reject(err) : resolve(text)));
}

module.exports = { buildGraph, turtle, ns };
