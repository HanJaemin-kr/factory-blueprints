'use strict';

const { markdown } = require('./draft');

// Cross-check key fields against raw MCP records, independently of the sentence builder.
function checkRecords(reference, report, errors, missing) {
    const { part, production, stock, hypotheses } = reference.evidence;
    const local = iri => decodeURIComponent(iri.split(':').pop());
    function check(kind, refs, tokens) {
        const candidates = report.facts.filter(f => f.kind === kind);
        if (!candidates.length) return missing.push(kind + '.record');
        const matching = candidates.filter(f => refs.every(id => f.sources?.includes(id)));
        if (!matching.length) missing.push(kind + '.reference');
        if (!candidates.some(f => tokens.every(token => f.text.includes(token)))) errors.push(kind + '.value');
    }
    check('installation', [part], [local(part)]);
    for (const run of production.match ? [production.match] : production.candidates) {
        check('production', [run.id, run.order, run.lot], [local(run.order) + ' / ' + local(run.lot)]);
    }
    if (stock.available != null) {
        const count = (reference.language === 'ko' ? '가용 ' : 'available ') + stock.available + ' ' + stock.unit;
        check('spares', [stock.item, stock.warehouse], [local(stock.item), local(stock.warehouse), count]);
    }
    for (const h of hypotheses) {
        check('diagnosis', [h.id, h.evidence], [local(h.target), h.indicator]);
        for (const r of h.reviews) {
            check('inspection', [r.review, r.workOrder], [local(r.workOrder), r.completedAt]);
        }
    }
}

// Compare exact statements because step 18 permits extraction only.
function audit(reference, report, rendered) {
    const expected = new Map(reference.facts.map((fact, i) => ['F' + (i + 1), fact]));
    const errors = [];
    const missing = [];
    const known = new Set(report.facts.map(f => f.id));
    const safe = { ...report, facts: report.facts.map(f => ({ ...f, sources: f.sources ?? [] })),
        highlights: report.highlights.filter(id => known.has(id)), open: report.open.filter(id => known.has(id)) };
    const canonical = markdown(safe);
    rendered ??= canonical;
    const lines = rendered.split(/\r?\n/);
    checkRecords(reference, report, errors, missing);
    const seen = new Set();
    for (const field of ['siteId', 'assetId', 'event', 'eventId', 'measurementPointId', 'capturedAt', 'simulated']) {
        if (report.summary[field] !== reference.summary[field]) errors.push('summary.' + field);
    }
    if (report.reviewAsOf !== reference.reviewAsOf) errors.push('reviewAsOf');
    if (report.reviewRequired !== true || report.status !== 'draft') errors.push('reviewRequired');
    for (const fact of report.facts) {
        const { id } = fact;
        const source = expected.get(id);
        if (!source || seen.has(id)) {
            errors.push('unexpected:' + id);
            continue;
        }
        seen.add(id);
        for (const key of ['text', 'domain', 'kind', 'unresolved']) {
            if (fact[key] !== source[key]) errors.push(id + '.' + key);
        }
        const refs = fact.sources ?? [];
        if (refs.some(ref => !source.sources.includes(ref))) errors.push(id + '.wrongSource');
        if (source.sources.some(ref => !refs.includes(ref)) ||
            !lines.includes('[^' + id + ']: ' + refs.join(' · '))) missing.push(id + '.citation');
        if (!lines.includes('- ' + fact.text + ' [^' + id + ']')) missing.push(id + '.statement');
        if (source.unresolved && !report.open.includes(id)) missing.push(id + '.uncertainty');
        if (!source.unresolved && report.open.includes(id)) errors.push(id + '.falseUncertainty');
    }
    for (const id of expected.keys()) if (!seen.has(id)) missing.push(id + '.fact');
    for (const id of [...report.highlights, ...report.open]) if (!seen.has(id)) errors.push('dangling:' + id);
    if (new Set(report.highlights).size !== 2) errors.push('highlights');
    if (rendered !== canonical) errors.push('renderMismatch');
    return { expectedFacts: expected.size, errors, missing, highlights: report.highlights,
        question: report.question, open: report.open };
}

module.exports = audit;
