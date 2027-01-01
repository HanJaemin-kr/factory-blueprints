'use strict';

const aasTerms = require('../../knowledge/aas/mapping.json');

// The flow embeds this function and the same validated term map.
async function readBearing(source, assetId, capturedAt, position = null) {
    function semanticId(element) {
        const ref = element?.semanticId;
        const key = ref?.keys?.[0];
        if (ref?.type !== 'ExternalReference' || !Array.isArray(ref.keys) || ref.keys.length !== 1 ||
            key?.type !== 'GlobalReference' || typeof key.value !== 'string' || !key.value) {
            throw new Error('Invalid semanticId on ' + element?.idShort);
        }
        return key.value;
    }

    function check(element, name) {
        const term = aasTerms[name];
        if (semanticId(element) !== term.semanticId || element.modelType !== term.modelType ||
            (term.valueType && element.valueType !== term.valueType)) {
            throw new Error('Invalid AAS mapping for ' + name + ' on ' + element.idShort);
        }
        return element;
    }

    function fields(entry) {
        check(entry, 'Installation');
        const names = ['positionCode', 'installedAt', 'removedAt', 'installedSpecification'];
        const values = {};
        for (const item of entry.value) {
            const id = semanticId(item);
            const name = names.find(n => aasTerms[n].semanticId === id);
            if (!name || values[name]) throw new Error('Unknown or duplicate installation field: ' + id);
            values[name] = check(item, name);
        }
        if (!values.installedAt || !values.installedSpecification) throw new Error('Incomplete installation: ' + entry.idShort);
        return values;
    }

    function one(items, match, label) {
        const hits = items.filter(match);
        if (hits.length !== 1) throw new Error('Expected exactly one ' + label + ' for ' + assetId);
        return hits[0];
    }

    function time(value) {
        const ms = Date.parse(value);
        if (!Number.isFinite(ms) || !/T.*(?:Z|[+-]\d\d:\d\d)$/.test(value)) {
            throw new Error('Invalid or unzoned timestamp: ' + value);
        }
        return ms;
    }

    async function dereference(ref) {
        const keys = ref?.keys;
        if (ref?.type !== 'ModelReference' || keys?.length !== 1 || keys[0].type !== 'Submodel') {
            throw new Error('Expected a submodel reference');
        }
        if (typeof source === 'function') return source('submodels', keys[0].value);
        return one(source.submodels, s => s.id === keys[0].value, 'referenced submodel');
    }

    const at = time(capturedAt);
    // A remote reader loads just this shell, its history and the active specification.
    const shells = typeof source === 'function'
        ? [await source('shells', 'urn:factory-blueprints:shell:' + assetId)]
        : source.assetAdministrationShells;
    const shell = one(shells,
        s => s.assetInformation.globalAssetId === 'urn:factory-blueprints:asset:' + assetId, 'asset shell');
    const history = check(one(await Promise.all(shell.submodels.map(dereference)),
        s => s.semanticId && semanticId(s) === aasTerms.InstallationHistory.semanticId,
        'installation history'), 'InstallationHistory');
    const entries = history.submodelElements.map(entry => ({ entry, values: fields(entry) }));
    const { entry, values } = one(entries, ({ values }) => {
        const { positionCode, installedAt, removedAt } = values;
        if (positionCode && !positionCode.value) throw new Error('Invalid bearing position');
        if ((positionCode?.value ?? null) !== position) return false;
        const start = time(installedAt.value);
        const end = removedAt ? time(removedAt.value) : Infinity;
        if (end <= start) throw new Error('Invalid installation period');
        return start <= at && at < end;
    }, 'active bearing');
    const spec = check(await dereference(values.installedSpecification.value), 'Specification');
    const order = check(one(spec.submodelElements,
        p => p.semanticId && semanticId(p) === aasTerms.bpfoOrder.semanticId, 'BPFO order'), 'bpfoOrder');
    const bpfo = Number(order.value);
    if (typeof order.value !== 'string' || !/^[+]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(order.value) ||
        !Number.isFinite(bpfo) || bpfo <= 0) throw new Error('Invalid BPFO order');

    const mapped = { InstallationHistory: history, Installation: entry, ...values, Specification: spec, bpfoOrder: order };
    const aasMapping = Object.fromEntries(Object.entries(mapped).map(([name, item]) =>
        [name, { idShort: item.idShort, semanticId: semanticId(item) }]));
    aasMapping.bpfoOrder.unit = aasTerms.bpfoOrder.unit;
    return {
        installedAt: new Date(values.installedAt.value).toISOString(),
        removedAt: values.removedAt ? new Date(values.removedAt.value).toISOString() : null,
        installationId: entry.idShort, bearing: { model: spec.idShort, specificationId: spec.id, bpfo }, aasMapping
    };
}

async function resolveBearing(...args) {
    const { installationId, bearing } = await readBearing(...args);
    return { installationId, ...bearing };
}

module.exports = resolveBearing;
module.exports.readBearing = readBearing;
