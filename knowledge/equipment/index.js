'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Parser, Store } = require('n3');
const timestamp = require('../../blueprints/pump-handover/timestamp');
const terms = require('../core.json');
const { reference } = require('../core');

const eq = 'urn:factory-blueprints:equipment:';
const type = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const subclass = 'http://www.w3.org/2000/01/rdf-schema#subClassOf';
const dateTime = 'http://www.w3.org/2001/XMLSchema#dateTime';
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');

// Compile the small example graph once. The runtime flow needs only the resulting rows.
function compile(example = read('example.ttl'), ontology = read('equipment.ttl')) {
    const schema = new Store(new Parser().parse(ontology));
    const graph = new Store(new Parser().parse(example));
    const instances = kind => graph.getSubjects(type, eq + kind, null).map(t => t.value);

    function link(subject, predicate, target) {
        const values = graph.getObjects(subject, eq + predicate, null);
        if (values.length !== 1 || values[0].termType !== 'NamedNode') {
            throw new Error('Expected one ' + predicate + ' on ' + subject);
        }
        const node = values[0];
        const classes = graph.getObjects(node, type, null);
        if (!classes.some(c => c.value === eq + target || schema.countQuads(c, subclass, eq + target, null))) {
            throw new Error('Missing ' + target + ' reference: ' + node.value);
        }
        return node.value;
    }

    function targetType(resource, base) {
        const types = graph.getObjects(resource, type, null)
            .filter(t => schema.countQuads(t, subclass, eq + base, null));
        if (types.length > 1) throw new Error('Ambiguous equipment type: ' + resource);
        return types[0]?.value ?? eq + base;
    }

    function instant(subject, predicate, optional = false) {
        const values = graph.getObjects(subject, eq + predicate, null);
        if (!values.length && optional) return null;
        if (values.length !== 1 || values[0].datatype?.value !== dateTime) {
            throw new Error('Expected one xsd:dateTime for ' + predicate);
        }
        return new Date(timestamp(values[0].value, 'equipment')).toISOString();
    }

    const points = instances('MeasurementPoint').map(point => ({
        point, position: link(point, 'observes', 'Position')
    }));
    function localKey(resource, kind, parent = '') {
        const prefix = terms.namespace + kind + ':' + parent;
        if (!resource.startsWith(prefix) || !/^[^:]+$/.test(resource.slice(prefix.length))) {
            throw new Error('Invalid ' + kind + ' scope: ' + resource);
        }
        return resource.slice(prefix.length);
    }
    const rows = [];
    const periods = new Map();
    for (const installation of instances('Installation')) {
        const position = link(installation, 'atPosition', 'Position');
        const asset = link(position, 'positionOf', 'Asset');
        const site = link(asset, 'atSite', 'Site');
        const part = link(installation, 'component', 'Component');
        const specification = link(part, 'hasSpecification', 'Specification');
        const assetType = targetType(asset, 'Asset');
        const partType = targetType(part, 'Component');
        const siteKey = localKey(site, 'site') + ':';
        const assetKey = siteKey + localKey(asset, 'asset', siteKey) + ':';
        localKey(part, 'part', siteKey);
        localKey(installation, 'installation', assetKey);
        localKey(position, 'position', assetKey);
        const installedAt = instant(installation, 'installedAt');
        const removedAt = instant(installation, 'removedAt', true);
        if (removedAt && installedAt >= removedAt) throw new Error('Invalid installation interval: ' + installation);
        for (const resource of [position, part]) {
            const spans = periods.get(resource) || [];
            if (spans.some(p => (!p.end || installedAt < p.end) && (!removedAt || p.start < removedAt))) {
                throw new Error('Overlapping installations: ' + resource);
            }
            spans.push({ start: installedAt, end: removedAt });
            periods.set(resource, spans);
        }
        const matches = points.filter(p => p.position === position);
        if (!matches.length) throw new Error('No measurement point for ' + position);
        for (const { point } of matches) {
            localKey(point, 'point', assetKey);
            rows.push({ site, asset, assetType, point, position, installation, part, partType, specification, installedAt, removedAt });
        }
    }
    if (!rows.length) throw new Error('No equipment installations');
    return rows;
}

// Shared with Node-RED. All three timestamps are normalized UTC milliseconds.
function equipmentAt(rows, semantics, specificationId) {
    const { refs, asOf } = semantics;
    const active = rows.filter(r => r.site === refs.site && r.asset === refs.asset && r.point === refs.point &&
        r.installedAt <= asOf && (!r.removedAt || asOf < r.removedAt));
    if (!active.length) return { status: 'unmapped' };
    if (active.length !== 1) return { status: 'conflict' };
    const row = active[0];
    if ((refs.installation && refs.installation !== row.installation) ||
        (specificationId && specificationId !== row.specification)) return { status: 'conflict' };
    return { status: 'matched', ...row };
}

function lookup(rows, siteId, assetId, measurementPointId, capturedAt) {
    const fields = { siteId, assetId, measurementPointId };
    const refs = {};
    for (const kind of ['site', 'asset', 'point']) refs[kind] = reference(terms, kind, fields);
    const asOf = new Date(timestamp(capturedAt, 'equipment')).toISOString();
    return equipmentAt(rows, { refs, asOf });
}

if (require.main === module) {
    try {
        const args = process.argv.slice(2);
        if (args.length && args.length !== 4) throw new Error('Expected site, asset, point and zoned time');
        const result = lookup(compile(), ...(args.length ? args :
            ['factory-01', 'pump-01', 'pump-bearing-radial', '2026-05-12T08:00:00Z']));
        console.log(JSON.stringify(result, null, 2));
        if (result.status !== 'matched') process.exitCode = 1;
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}

module.exports = { compile, equipmentAt, lookup };
