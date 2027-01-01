'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Parser, Store } = require('n3');
const { FAULTS } = require('node-red-contrib-vibration/lib/diagnose');
const { compileModes } = require('../failure');

function compileRules(source = fs.readFileSync(path.join(__dirname, 'diagnosis.ttl'), 'utf8')) {
    const dx = 'urn:factory-blueprints:diagnosis:';
    const type = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
    const graph = new Store(new Parser().parse(source));
    const remaining = new Map(compileModes().map(m => [m.mode, m]));
    const rules = [];
    for (const rule of graph.getSubjects(type, dx + 'Rule', null)) {
        function one(name, kind) {
            const values = graph.getObjects(rule, dx + name, null);
            if (values.length !== 1 || values[0].termType !== kind) throw new Error('Invalid ' + name + ' on ' + rule.value);
            return values[0].value;
        }
        const mode = one('suggestsMode', 'NamedNode');
        const method = one('usesMethod', 'NamedNode');
        const indicator = one('indicator', 'Literal');
        const entry = remaining.get(mode);
        if (!entry || rule.termType !== 'NamedNode') throw new Error('Unknown or duplicate diagnosis rule: ' + mode);
        const bearing = entry.scope === 'part';
        const code = bearing ? FAULTS[indicator] : ({ '1X': 'unbalance', '2X': 'misalignment' })[indicator];
        if (code !== entry.code || method !== dx + (bearing ? 'EnvelopeHarmonics' : 'ShaftHarmonics') ||
            !graph.countQuads(method, type, dx + 'Method', null)) {
            throw new Error('Invalid method or indicator for ' + entry.code);
        }
        rules.push({ id: rule.value, mode, method, indicator, bearing });
        remaining.delete(mode);
    }
    if (remaining.size) throw new Error('Missing diagnosis rule for ' + [...remaining.keys()].join(', '));
    return { rules, analyzer: 'node-red-contrib-vibration',
        configuredVersion: require('../../package.json').dependencies['node-red-contrib-vibration'] };
}

// Embedded in the offline Node-RED flow. Never infer a confirmed fault from a finding.
function traceDiagnosis(catalog, report, result) {
    const { event, point } = report.semantics.refs;
    const observation = { id: event, point, capturedAt: report.measurement.capturedAt, simulated: report.measurement.simulated };
    const analysis = { id: event + ':analysis', analyzes: event, analyzer: report.analyzerResult?.analyzer.id ?? catalog.analyzer,
        configuredVersion: report.analyzerResult?.analyzer.version ?? catalog.configuredVersion, rpm: report.rpm, warnings: report.warnings };
    const evidence = [];
    const hypotheses = [];
    const unresolved = [];
    for (const mapping of report.failureModes) {
        const { findingIndex, mode, target } = mapping;
        const finding = report.findings[findingIndex];
        const rule = catalog.rules.find(r => r.mode === mode);
        const metrics = rule?.bearing ? result.bearing?.[rule.indicator] : result.shaft;
        const keys = rule?.bearing ? ['freq', 'ratio', 'harmonics'] : ['x1', 'x2', 'x2_x1'];
        const complete = rule && typeof finding.evidence === 'string' && finding.evidence.trim() &&
            keys.every(key => Number.isFinite(metrics?.[key]));
        const id = analysis.id + ':evidence:' + findingIndex;
        if (complete) {
            evidence.push({ id, findingIndex, generatedBy: analysis.id, appliesRule: rule.id,
                method: rule.method, indicator: rule.indicator, metrics: { ...metrics }, text: finding.evidence });
        }
        if (mapping.status !== 'candidate' || !target || !complete) {
            const reason = mapping.status !== 'candidate' ? mapping.status :
                !target ? 'unresolved-target' : !rule ? 'unknown-rule' : 'missing-evidence';
            unresolved.push({ findingIndex, reason });
            continue;
        }
        hypotheses.push({ id: analysis.id + ':hypothesis:' + findingIndex, supportedBy: id,
            mode, target, status: 'suspected', confidence: finding.confidence ?? null });
    }
    const status = !Array.isArray(report.findings) ? 'unavailable' : !report.findings.length ? 'no-finding' :
        unresolved.length ? (hypotheses.length ? 'partial' : 'unresolved') : 'suspected';
    return { status, observation, analysis, evidence, hypotheses, unresolved };
}

module.exports = { compileRules, traceDiagnosis };
