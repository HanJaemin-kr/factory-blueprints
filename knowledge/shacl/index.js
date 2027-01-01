'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Parser, Store, DataFactory } = require('n3');
const SHACLValidator = require('rdf-validate-shacl').default;
const { reference } = require('../core');

const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const eq = 'urn:factory-blueprints:equipment:';
const check = 'urn:factory-blueprints:check:';
const type = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const { namedNode, literal } = DataFactory;

function parse(source) {
    return new Parser({ format: 'Turtle' }).parse(source);
}

// Project source values as supplied. Unit expectations live in the shapes.
function addExamples(data, {
    terms = require('../core.json'),
    measurement = require('../../contracts/measurement.example.json'),
    aas = require('../../blueprints/pump-handover/aas.json'),
    mapping = require('../aas/mapping.json'),
    inventories = require('../../blueprints/pump-handover/sites').profiles.map(p => p.erp)
} = {}) {
    const link = (s, p, o) => data.addQuad(namedNode(s), namedNode(p), namedNode(o));
    function unit(subject, value) {
        if (typeof value === 'string') data.addQuad(namedNode(subject), namedNode(check + 'unit'), literal(value));
    }
    for (const [field, quantity] of Object.entries(terms.quantities)) {
        unit('urn:factory-blueprints:quantity:' + field, quantity.unit);
    }
    if (measurement) {
        const event = reference(terms, 'event', measurement);
        link(event, type, 'urn:factory-blueprints:diagnosis:Observation');
        for (const field of ['point', 'installation']) link(event, check + field, reference(terms, field, measurement));
        unit(event, measurement.accelerationUnit);
    }

    for (const model of aas.submodels) {
        if (model.semanticId?.keys?.[0]?.value !== mapping.Specification.semanticId) continue;
        unit(model.id, mapping.bpfoOrder.unit);
        for (const element of model.submodelElements) {
            if (element.semanticId?.keys?.[0]?.value !== mapping.bpfoOrder.semanticId) continue;
            const datatype = element.valueType?.replace(/^xs:/, 'http://www.w3.org/2001/XMLSchema#');
            data.addQuad(namedNode(model.id), namedNode(eq + 'bpfoOrder'),
                literal(String(element.value), namedNode(datatype || 'urn:unknown')));
        }
    }

    const pm = 'urn:factory-blueprints:production:';
    for (const { siteId, warehouseId, items, snapshots } of inventories) {
        const itemId = key => terms.namespace + 'Item:' + [siteId, key].map(encodeURIComponent).join(':');
        for (const item of items) {
            const subject = itemId(item.itemId);
            link(subject, type, pm + 'Item');
            if (item.specificationId) link(subject, pm + 'specification', item.specificationId);
            unit(subject, item.unit);
        }
        for (const snapshot of snapshots) {
            for (const balance of snapshot.balances) {
                const subject = terms.namespace + 'Balance:' +
                    [siteId, warehouseId, snapshot.snapshotId, balance.itemId].map(encodeURIComponent).join(':');
                link(subject, type, pm + 'Balance');
                link(subject, pm + 'item', itemId(balance.itemId));
                unit(subject, balance.unit);
            }
        }
    }
}

function buildDataset({ equipment, examples } = {}) {
    const bundled = equipment === undefined;
    const records = parse(bundled ? read('../equipment/example.ttl') : equipment);
    const data = new Store(parse(read('../equipment/equipment.ttl')));
    data.addQuads(records);
    if (bundled) {
        for (const name of ['failure', 'diagnosis', 'maintenance', 'production']) {
            data.addQuads(parse(read('../' + name + '/' + name + '.ttl')));
        }
        addExamples(data, examples);
    }
    return data;
}

async function validate(options = {}) {
    return validateDataset(buildDataset(options), { bundled: options.equipment === undefined });
}

async function validateDataset(data, { bundled = true, graph = false } = {}) {
    const shapes = new Store(parse(read('equipment.ttl')));
    if (bundled) shapes.addQuads(parse(read('blueprint.ttl')));
    if (graph) shapes.addQuads(parse(read('graph.ttl')));
    const report = await new SHACLValidator(shapes).validate(data);
    function pathLabel(term) {
        if (term?.termType !== 'BlankNode') return term?.value ?? null;
        const inverse = shapes.getObjects(term, 'http://www.w3.org/ns/shacl#inversePath', null);
        return inverse.length ? '^' + inverse[0].value : term.value;
    }
    const issues = report.results.map(r => ({
        focus: r.focusNode.value, path: pathLabel(r.path), value: r.value?.value ?? null,
        constraint: r.sourceConstraintComponent.value.split('#').pop(),
        message: r.message.map(m => m.value).join(' ')
    }));
    if (!data.countQuads(null, type, eq + 'Installation', null)) {
        issues.push({ focus: 'equipment', path: type, value: null, constraint: 'MissingInstallation',
            message: 'Supply at least one eq:Installation in this equipment graph.' });
    }
    return { conforms: report.conforms && !issues.length, triples: data.size, issues };
}

async function main(args) {
    const json = args.includes('--json');
    const rest = args.filter(arg => arg !== '--json');
    if (rest.length && (rest.length !== 2 || rest[0] !== '--equipment')) {
        throw new Error('Usage: npm run shacl:check -- [--equipment FILE.ttl] [--json]');
    }
    const result = await validate(rest.length ? { equipment: fs.readFileSync(rest[1], 'utf8') } : {});
    if (json) console.log(JSON.stringify(result, null, 2));
    else {
        console.log('SHACL ' + (result.conforms ? 'PASS' : 'FAIL') + ' | ' + result.triples +
            ' triples | ' + result.issues.length + ' issues');
        for (const issue of result.issues) {
            console.error([issue.focus, issue.path, issue.constraint, issue.message].filter(Boolean).join(' | '));
        }
    }
    if (!result.conforms) process.exitCode = 1;
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 2;
});

module.exports = { validate, buildDataset, validateDataset };
