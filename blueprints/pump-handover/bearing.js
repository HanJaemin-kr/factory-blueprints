'use strict';

function resolveBearing(environment, assetId, capturedAt) {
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

    function dereference(ref) {
        const keys = ref?.keys;
        if (ref?.type !== 'ModelReference' || keys?.length !== 1 || keys[0].type !== 'Submodel') {
            throw new Error('Expected a submodel reference');
        }
        return one(environment.submodels, s => s.id === keys[0].value, 'referenced submodel');
    }

    const at = time(capturedAt);
    const shell = one(environment.assetAdministrationShells,
        s => s.assetInformation.globalAssetId === 'urn:factory-blueprints:asset:' + assetId, 'pump shell');
    const history = one(shell.submodels.map(dereference), s => s.idShort === 'Installations', 'installation history');
    const fit = one(history.submodelElements, entry => {
        const start = time(one(entry.value, p => p.idShort === 'InstalledAt', 'installation time').value);
        const end = entry.value.filter(p => p.idShort === 'RemovedAt');
        if (end.length > 1) throw new Error('Multiple removal times');
        return start <= at && (!end.length || at < time(end[0].value));
    }, 'active bearing');
    const spec = dereference(one(fit.value, p => p.idShort === 'Specification', 'specification').value);
    const bpfo = Number(one(spec.submodelElements, p => p.idShort === 'BpfoOrder', 'BPFO order').value);
    if (!Number.isFinite(bpfo) || bpfo <= 0) throw new Error('Invalid BPFO order');
    return { model: spec.idShort, specificationId: spec.id, bpfo };
}

module.exports = resolveBearing;
