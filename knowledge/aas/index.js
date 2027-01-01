'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Parser, Store } = require('n3');
const { reference, requireUnit } = require('../core');
const terms = require('../core.json');
const { compile } = require('../equipment');
const { profiles } = require('../../blueprints/pump-handover/sites');
const { readBearing } = require('../../blueprints/pump-handover/bearing');
const mapping = require('./mapping.json');

function compileAasTerms(entries = mapping, ontology = fs.readFileSync(path.join(__dirname, '../equipment/equipment.ttl'), 'utf8')) {
    const graph = new Store(new Parser().parse(ontology));
    const eq = 'urn:factory-blueprints:equipment:';
    const type = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
    const rdfs = 'http://www.w3.org/2000/01/rdf-schema#';
    const owl = 'http://www.w3.org/2002/07/owl#';
    const kinds = { Submodel: 'Class', SubmodelElementCollection: 'Class',
        Property: 'DatatypeProperty', ReferenceElement: 'ObjectProperty' };
    for (const name of ['InstallationHistory', 'Installation', 'Specification', 'installedAt',
        'removedAt', 'positionCode', 'installedSpecification', 'bpfoOrder']) {
        const term = entries[name];
        if (term?.semanticId !== eq + name || !graph.countQuads(term.semanticId, type, owl + kinds[term.modelType], null)) {
            throw new Error('Unknown or incompatible equipment term: ' + name);
        }
        if (term.modelType === 'Property' || term.modelType === 'ReferenceElement') {
            const domain = name === 'bpfoOrder' ? 'Specification' : 'Installation';
            const range = term.modelType === 'ReferenceElement' ? eq + 'Specification' :
                term.valueType?.replace(/^xs:/, 'http://www.w3.org/2001/XMLSchema#');
            if (!range || !graph.countQuads(term.semanticId, rdfs + 'domain', eq + domain, null) ||
                !graph.countQuads(term.semanticId, rdfs + 'range', range, null)) {
                throw new Error('Invalid domain or range for ' + name);
            }
        }
    }
    requireUnit(terms, 'bearing.bpfo', entries.bpfoOrder.unit);
    return entries;
}

// Cross-check every equipment interval, including the retired pump bearing.
async function checkInstallations(source = require('../../blueprints/pump-handover/aas.json')) {
    compileAasTerms();
    const rows = compile();
    const result = [];
    for (const { site } of profiles) {
        for (const [assetId, points] of Object.entries(site.points)) {
            for (const [measurementPointId, position] of Object.entries(points)) {
                const fields = { siteId: site.siteId, assetId, measurementPointId };
                const point = reference(terms, 'point', fields);
                const matches = rows.filter(r => r.point === point);
                if (!matches.length) throw new Error('Unmapped AAS point: ' + point);
                for (const row of matches) {
                    const fit = await readBearing(source, site.aasIds[assetId], row.installedAt, position);
                    const installation = reference(terms, 'installation', { ...fields, componentId: fit.installationId });
                    if (installation !== row.installation || fit.bearing.specificationId !== row.specification ||
                        fit.installedAt !== row.installedAt || fit.removedAt !== row.removedAt) {
                        throw new Error('AAS disagrees with equipment history: ' + row.installation);
                    }
                    result.push({ ...fields, fit: fit.installationId, startField: fit.aasMapping.installedAt.idShort,
                        model: fit.bearing.model, bpfoOrder: fit.bearing.bpfo });
                }
            }
        }
    }
    return result;
}

if (require.main === module) {
    checkInstallations().then(rows => console.table(rows)).catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}

module.exports = { compileAasTerms, checkInstallations };
