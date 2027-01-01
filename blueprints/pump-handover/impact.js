'use strict';

// A capture is one instant. Never expand it into a presumed fault interval.
function assessImpact(report) {
    const { measurement: m, production, maintenance, inventory, findings, lastService } = report;
    const unknowns = [];
    const checks = [];
    const candidateRuns = [];
    let status = 'no-finding';

    if (!Array.isArray(findings)) {
        status = 'unresolved';
        unknowns.push('analysis.missing');
        checks.push('Verify the analysis result before attributing a production run.');
    } else if (findings.length) {
        checks.push('Verify the vibration finding against inspection and operating records.');
        if (production?.status === 'matched' && production.match) {
            status = 'review';
            candidateRuns.push(production.match);
        } else if (production?.status === 'ambiguous' && production.candidates?.length > 1) {
            status = 'ambiguous';
            candidateRuns.push(...production.candidates);
            checks.push('Reconcile overlapping MES runs before selecting a lot.');
        } else {
            status = 'unresolved';
            checks.push('Check the line assignment and MES coverage at capture time.');
        }
        if (candidateRuns.length) checks.push('Compare the candidate lots with quality and line event records.');
        unknowns.push('equipment-failure', 'lot-quality', 'line-stoppage');
    }

    const mappings = report.failureModes ?? [];
    const unresolved = new Set(mappings.filter(m => m.status !== 'candidate').map(m => m.status));
    if (unresolved.size) {
        for (const reason of unresolved) unknowns.push('failure-mode.' + reason);
        checks.push('Verify the finding code and the equipment or component it applies to.');
    }
    if (report.equipment && report.equipment.status !== 'matched') {
        unknowns.push('equipment.' + report.equipment.status);
        checks.push('Reconcile the installed part with the AAS and equipment history.');
    }
    if (production?.status !== 'matched' || !production.match) {
        unknowns.push('mes.' + (production?.status === 'matched' ? 'missing' : production?.status || 'missing'));
    }
    if (maintenance?.status !== 'matched' || !lastService) {
        unknowns.push('cmms.' + (maintenance?.status === 'matched' ? 'missing' : maintenance?.status || 'missing'));
    }
    const stockKnown = ['available', 'unavailable'].includes(inventory?.status) &&
        Number.isSafeInteger(inventory.available) && inventory.available >= 0 &&
        (inventory.available === 0) === (inventory.status === 'unavailable');
    if (!stockKnown) {
        unknowns.push('erp.' + (['available', 'unavailable'].includes(inventory?.status) ?
            'invalid' : inventory?.status || 'missing'));
    }
    if (status !== 'no-finding') {
        if (!stockKnown) checks.push('Verify the stock balance and reservations.');
        else if (inventory.available === 0) checks.push('Check current spare availability before planning replacement.');
        if (maintenance?.openOrders?.length) checks.push('Check existing work orders before scheduling another task.');
        if (!lastService) checks.push('Verify the latest completed service in CMMS.');
    }

    return {
        status, candidateRuns, unknowns, checks,
        evidence: {
            siteId: m.siteId, assetId: m.assetId, point: m.measurementPointId,
            eventId: m.eventId, idOrigin: m.idOrigin, capturedAt: m.capturedAt, simulated: m.simulated,
            part: report.equipment?.part ?? null, installation: report.equipment?.installation ?? null,
            specificationId: report.bearing?.specificationId, bpfoHz: report.bpfoHz, bpfoRatio: report.bpfoRatio,
            failureModes: mappings.filter(m => m.status === 'candidate')
                .map(({ findingIndex, mode, target, status }) => ({ findingIndex, mode, target, status })),
            findings: Array.isArray(findings) ? findings.map(f => f.fault) : [], warnings: report.warnings ?? [],
            mesSnapshot: production?.snapshotId ?? null,
            erpSnapshot: inventory?.snapshotId ?? null, itemId: inventory?.itemId ?? null,
            available: stockKnown ? inventory.available : null,
            cmmsSnapshot: maintenance?.snapshotId ?? null,
            lastCompleted: lastService?.workOrder ?? null,
            openOrders: (maintenance?.openOrders ?? []).map(o => o.workOrder)
        }
    };
}

module.exports = assessImpact;
