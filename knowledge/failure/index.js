'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Parser, Store } = require('n3');

const fm = 'urn:factory-blueprints:failure:';
const eq = 'urn:factory-blueprints:equipment:';
const type = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const rdfs = 'http://www.w3.org/2000/01/rdf-schema#';
const owlClass = 'http://www.w3.org/2002/07/owl#Class';
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');

function compileModes(source = read('failure.ttl')) {
    const graph = new Store(new Parser().parse(source));
    const equipment = new Store(new Parser().parse(read('../equipment/equipment.ttl')));
    const modes = [];
    const codes = new Set();
    const groups = new Map([
        [fm + 'BearingMode', { scope: 'part', base: 'Component' }],
        [fm + 'RotatingEquipmentMode', { scope: 'asset', base: 'Asset' }]
    ]);
    for (const [group, { scope, base }] of groups) {
        for (const subject of graph.getSubjects(type, group, null)) {
            const values = graph.getObjects(subject, fm + 'findingCode', null);
            const code = values[0]?.value;
            if (subject.termType !== 'NamedNode' || values.length !== 1 ||
                values[0].datatype?.value !== 'http://www.w3.org/2001/XMLSchema#string' ||
                !/^[a-z][a-z0-9-]*$/.test(code) || codes.has(code)) {
                throw new Error('Missing, invalid or duplicate finding code: ' + subject.value);
            }
            codes.add(code);
            const targets = graph.getObjects(subject, fm + 'appliesTo', null);
            if (!targets.length || targets.some(t => t.termType !== 'NamedNode' ||
                !equipment.countQuads(t, type, owlClass, null) ||
                !equipment.countQuads(t, rdfs + 'subClassOf', eq + base, null))) {
                throw new Error('Invalid applicability for ' + code);
            }
            const labels = {};
            for (const lang of ['ko', 'en']) {
                const names = graph.getObjects(subject, rdfs + 'label', null).filter(t => t.language === lang);
                if (names.length !== 1 || !names[0].value.trim()) throw new Error('Missing or ambiguous label: ' + code);
                labels[lang] = names[0].value;
            }
            modes.push({ code, mode: subject.value, scope, labels, appliesTo: targets.map(t => t.value) });
        }
    }
    if (!modes.length || graph.getSubjects(fm + 'findingCode', null, null).length !== modes.length) {
        throw new Error('Unknown failure mode group or empty catalog');
    }
    return modes;
}

// Only code and type matches are asserted. A finding is never an inspection result.
function classifyFindings(modes, equipment, findings) {
    if (!Array.isArray(findings)) return [];
    return findings.map((finding, findingIndex) => {
        const code = finding?.fault ?? null;
        const mode = modes.find(m => m.code === code);
        const result = { findingIndex, code, mode: mode?.mode ?? null, scope: mode?.scope ?? null, target: null };
        if (!mode) return { ...result, status: 'unknown-code' };
        if (equipment?.status !== 'matched') return { ...result, status: 'unresolved-target' };
        const target = equipment[mode.scope];
        const targetType = equipment[mode.scope + 'Type'];
        if (!target || !targetType) return { ...result, status: 'unresolved-target' };
        if (!mode.appliesTo.includes(targetType)) return { ...result, status: 'not-applicable' };
        return { ...result, status: 'candidate', target, targetType };
    });
}

if (require.main === module) {
    const code = process.argv[2];
    const modes = compileModes();
    const result = code ? modes.find(m => m.code === code) : modes;
    if (result) console.log(JSON.stringify(result, null, 2));
    else {
        console.error('Unknown finding code: ' + code);
        process.exitCode = 1;
    }
}

module.exports = { compileModes, classifyFindings };
