'use strict';

const Ajv = require('ajv');
const { profiles, mapInput, validateProfiles } = require('../blueprints/pump-handover/sites');
const ajv = new Ajv({ ownProperties: true });
const validate = ajv.compile(require('./mapping.schema.json'));

// Return a separate set of profiles so callers opt into each mapping explicitly.
function applyMapping(mapping, originals = profiles) {
    if (!validate(mapping)) throw new Error(ajv.errorsText(validate.errors));
    const entries = structuredClone(originals);
    const sites = entries.map(entry => entry.site);
    for (const [i, row] of mapping.aliases.entries()) {
        const { siteId, code, assetId, aasId, measurementPointId } = row;
        const site = sites.find(s => s.siteId === siteId);
        const fail = message => { throw new Error('aliases[' + i + '] ' + message); };
        if (!site) fail('unknown site');
        if (Object.hasOwn(site.codes, code) || Object.hasOwn(site.points, code)) fail('duplicate or shadowed code');
        if (!Object.hasOwn(site.points, assetId)) fail('unknown canonical asset');
        if (site.aasIds[assetId] !== aasId) fail('AAS mismatch');
        if (!Object.hasOwn(site.points[assetId], measurementPointId)) fail('measurement point mismatch');
        site.codes[code] = assetId;
        const resolved = mapInput(sites, siteId, code);
        if (resolved.assetId !== assetId || resolved.aasId !== aasId) fail('alias lookup mismatch');
    }
    validateProfiles(entries);
    return entries;
}

module.exports = { applyMapping };
