'use strict';

const { ns } = require('./build');
const timestamp = require('../../blueprints/pump-handover/timestamp');
const { eq, dx, mt, pm, kg, check, rdf } = ns;

function query(graph, event, asOf) {
    const objects = (s, p) => graph.getObjects(s, p, null).map(t => t.value);
    const subjects = (p, o) => graph.getSubjects(p, o, null).map(t => t.value);
    function one(s, p, optional = false) {
        const found = objects(s, p);
        if (!found.length && optional) return null;
        if (found.length !== 1) throw new Error('Expected one ' + p + ' for ' + s);
        return found[0];
    }
    if (!event || !graph.countQuads(event, rdf + 'type', dx + 'Observation', null)) {
        throw new Error('Unknown observation: ' + event);
    }
    const capturedAt = one(event, kg + 'capturedAt');
    const at = timestamp(capturedAt, 'observation');
    const cutoff = timestamp(asOf ?? capturedAt, 'review');
    if (cutoff < at) throw new Error('Review time precedes the observation');
    const installation = one(event, check + 'installation');
    const assetOf = fit => one(one(fit, eq + 'atPosition'), eq + 'positionOf');
    const asset = assetOf(installation);
    const site = one(asset, eq + 'atSite');
    const part = one(installation, eq + 'component');
    const specification = one(part, eq + 'hasSpecification');
    function active(fit) {
        const end = one(fit, eq + 'removedAt', true);
        return Date.parse(one(fit, eq + 'installedAt')) <= at && (!end || at < Date.parse(end));
    }
    if (!active(installation) || one(one(event, check + 'point'), eq + 'observes') !== one(installation, eq + 'atPosition')) {
        throw new Error('Invalid installation for ' + event);
    }
    const peers = [];
    for (const component of subjects(eq + 'hasSpecification', specification)) {
        for (const fit of subjects(eq + 'component', component)) {
            const other = assetOf(fit);
            if (other !== asset && one(other, eq + 'atSite') === site && active(fit)) {
                peers.push({ asset: other, part: component, installation: fit });
            }
        }
    }
    function run(id) {
        if (!objects(id, pm + 'usesAsset').includes(asset) ||
            at < timestamp(one(id, kg + 'start'), 'run') || at >= timestamp(one(id, kg + 'end'), 'run')) {
            throw new Error('Run asset or interval mismatch');
        }
        return { id, order: one(id, pm + 'order'), lot: one(id, pm + 'lot') };
    }
    const match = one(event, pm + 'matchedRun', true);
    const production = { status: one(event, kg + 'productionStatus'), snapshot: one(event, kg + 'mesSnapshot'),
        match: match ? run(match) : null, candidates: objects(event, pm + 'candidateRun').map(run) };
    const balance = one(event, pm + 'observedBalance', true);
    const stock = { status: one(event, kg + 'inventoryStatus'), available: null };
    if (balance) {
        const item = one(balance, pm + 'item');
        if (one(item, pm + 'specification') !== specification) throw new Error('Spare specification mismatch');
        Object.assign(stock, { item, warehouse: one(balance, pm + 'warehouse'), snapshot: one(balance, kg + 'snapshot'),
            unit: one(balance, check + 'unit') });
        for (const key of ['onHand', 'reserved', 'available']) {
            const quantity = one(balance, pm + key, true);
            stock[key] = quantity === null ? null : Number(quantity);
        }
    }
    const hypotheses = [];
    for (const analysis of subjects(dx + 'analyzes', event)) {
        for (const evidence of subjects(dx + 'generatedBy', analysis)) {
            const rule = one(evidence, dx + 'appliesRule');
            for (const id of subjects(dx + 'supportedBy', evidence)) {
                const target = one(id, dx + 'target');
                const mode = one(id, dx + 'mode');
                if (![asset, part].includes(target) || one(rule, dx + 'suggestsMode') !== mode) {
                    throw new Error('Inconsistent hypothesis: ' + id);
                }
                const reviews = [];
                for (const review of subjects(mt + 'reviews', id)) {
                    for (const action of subjects(mt + 'records', review)) {
                        const completedAt = one(action, kg + 'completedAt');
                        const completed = timestamp(completedAt, 'review');
                        if (completed > cutoff) continue;
                        if (completed < at || one(review, kg + 'reviewedTarget') !== target ||
                            one(review, kg + 'reviewedMode') !== mode) throw new Error('Inconsistent review: ' + review);
                        reviews.push({ review, workOrder: one(action, mt + 'fulfills'), completedAt,
                            outcome: one(review, mt + 'outcome'), note: one(review, kg + 'text'),
                            removedPart: one(action, mt + 'removedPart', true), installedPart: one(action, mt + 'installedPart', true) });
                    }
                }
                hypotheses.push({ id, status: one(id, kg + 'status'), target, mode, evidence,
                    rule, method: one(rule, dx + 'usesMethod'), confidence: one(id, dx + 'confidence', true),
                    analyzer: one(analysis, kg + 'analyzer', true),
                    configuredVersion: one(analysis, kg + 'configuredVersion', true),
                    indicator: one(rule, dx + 'indicator'), text: one(evidence, kg + 'text'), reviews });
            }
        }
    }
    return { event, capturedAt, reviewAsOf: new Date(cutoff).toISOString(), simulated: one(event, kg + 'simulated') === 'true',
        site, asset, part, specification, production, peers, stock, diagnosis: one(event, kg + 'diagnosisStatus'), hypotheses };
}

module.exports = query;
