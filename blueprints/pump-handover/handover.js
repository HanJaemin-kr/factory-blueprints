'use strict';

const { assertOutput } = require('../../contracts/analyzer');
const { vibrationIndicators } = require('../../contracts/analyzer/vibration');
const assessImpact = require('./impact');
const { compile, equipmentAt } = require('../../knowledge/equipment');
const equipmentRows = compile();
const { compileModes, classifyFindings } = require('../../knowledge/failure');
const { compileRules, traceDiagnosis } = require('../../knowledge/diagnosis');
const { compileMaintenance, traceMaintenance } = require('../../knowledge/maintenance');
const { compileProduction, traceProduction } = require('../../knowledge/production');
const failureModes = compileModes();
const diagnosisCatalog = compileRules();
const maintenanceRows = compileMaintenance();
const productionCatalog = compileProduction();
const terms = require('../../knowledge/core.json');
const { describeMeasurement, requireUnit } = require('../../knowledge/core');

function buildHandover(msg, context, acceptDelivery) {
    const semantics = describeMeasurement(terms, msg.measurement);
    const output = msg.payload;
    assertOutput(semantics.refs, output);
    const result = vibrationIndicators(output);
    if (msg.inventory?.available != null) requireUnit(terms, 'inventory.available', msg.inventory.unit);
    if (acceptDelivery && msg.measurement.idOrigin === 'publisher') {
        const recent = context.get('recent') || [];
        if (!acceptDelivery(recent, msg.measurement, msg.deliveryContent)) return null;
        context.set('recent', recent);
    }
    delete msg.deliveryContent;
    const bpfo = result.bearing?.BPFO;
    msg.payload = {
        measurement: msg.measurement,
        semantics,
        equipment: equipmentAt(equipmentRows, semantics, msg.bearing.specificationId),
        siteMapping: msg.siteMapping,
        assetId: msg.topic,
        capturedAt: msg.capturedAt,
        bearing: msg.bearing,
        aasMapping: msg.aasMapping,
        bearingSource: msg.bearingSource,
        inputSource: msg.inputSource || 'inject',
        simulated: msg.simulated,
        analyzerResult: output,
        rpm: output.metrics['speed.rpm']?.value ?? msg.measurement.rpm,
        bpfoHz: bpfo?.freq ?? null,
        bpfoRatio: bpfo?.ratio ?? null,
        findings: output.status === 'ok' ? output.findings : null,
        warnings: output.warnings,
        production: msg.production,
        inventory: msg.inventory,
        maintenance: msg.maintenance,
        lastService: msg.lastService
    };
    msg.payload.failureModes = classifyFindings(failureModes, msg.payload.equipment, msg.payload.findings);
    msg.payload.diagnosis = traceDiagnosis(diagnosisCatalog, msg.payload, result);
    msg.payload.maintenanceTrace = traceMaintenance(maintenanceRows, msg.payload);
    msg.payload.productionTrace = traceProduction(productionCatalog, msg.payload);
    msg.payload.impact = assessImpact(msg.payload);
    return msg;
}

module.exports = buildHandover;
