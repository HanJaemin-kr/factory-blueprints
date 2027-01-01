'use strict';

const fs = require('node:fs');
const Ajv = require('ajv');
const terms = require('./core.json');
const { describeMeasurement } = require('./core');
const validate = new Ajv({ allErrors: true }).compile(require('../contracts/measurement.schema.json'));

// Reference checks are specific to the bundled sites. Other adapters can use the core alone.
async function checkMeasurement(input, checkReferences = false) {
    if (!validate(input)) throw new Error(JSON.stringify(validate.errors));
    const result = describeMeasurement(terms, input);
    if (checkReferences) {
        const { profiles, mapInput } = require('../blueprints/pump-handover/sites');
        const { resolvePoint } = require('../blueprints/pump-handover/measurement');
        const resolveBearing = require('../blueprints/pump-handover/bearing');
        const aas = require('../blueprints/pump-handover/aas.json');
        const { site, assetId, aasId } = mapInput(profiles.map(p => p.site), input.siteId, input.assetId);
        if (assetId !== input.assetId || site.lineId !== input.lineId) throw new Error('Expected canonical asset and line IDs');
        const { position } = resolvePoint(site, assetId, input.measurementPointId);
        const fit = await resolveBearing(aas, aasId, input.capturedAt, position);
        if (fit.installationId !== input.componentId) throw new Error('Wrong installation at capture time');
    }
    return result;
}

if (require.main === module) {
    const args = process.argv.slice(2);
    const file = args.find(arg => arg !== '--pump');
    Promise.resolve().then(() => {
        const input = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : require('../contracts/measurement.example.json');
        return checkMeasurement(input, !file || args.includes('--pump'));
    }).then(result => console.log(JSON.stringify(result, null, 2)))
        .catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = checkMeasurement;
