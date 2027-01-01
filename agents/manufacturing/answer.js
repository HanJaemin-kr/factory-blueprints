'use strict';

const local = iri => decodeURIComponent(iri.split(':').pop());

function describe(record, domains, language) {
    const say = (ko, en) => language === 'ko' ? ko : en;
    const facts = [];
    function add(domain, text, sources, unresolved = false, kind = domain) {
        facts.push({ domain, kind, text, sources: [record.summary.event, ...sources.filter(Boolean)], unresolved });
    }
    if (domains.includes('diagnosis')) {
        const { analysis, diagnosis, hypotheses, source } = record;
        const part = local(record.part);
        const names = { OuterRace: '외륜 이상', InnerRace: '내륜 이상', RollingElement: '전동체 이상',
            Cage: '유지기 이상', Unbalance: '불평형', Misalignment: '정렬 불량' };
        add('diagnosis', say('측정 당시 장착 부품은 ' + part + '입니다.', 'Installed at capture: ' + part + '.'),
            [source.installation, record.part, record.specification], false, 'installation');
        if (!hypotheses.length || diagnosis === 'partial') {
            const empty = diagnosis === 'no-finding';
            add('diagnosis', empty ? say('보고된 소견이 없습니다. 정상 여부는 별도 확인이 필요합니다.',
                'No reported findings. Equipment health remains unverified.') :
                say('분석 또는 근거가 불충분한 소견이 있습니다.', 'Some analysis or supporting evidence is unavailable.'),
            [analysis.id], !empty);
        }
        for (const h of hypotheses) {
            const mode = local(h.mode);
            const target = local(h.target);
            const freq = analysis.metrics[h.indicator + '.freq'];
            const indicator = h.indicator + (freq ? ' ' + freq.value + ' ' + freq.unit : '');
            add('diagnosis', say(target + ' ' + (names[mode] ?? mode) + ' 의심 · ' + indicator,
                'Suspected ' + mode + ' on ' + target + ' · ' + indicator), [h.id, h.evidence, h.rule, analysis.id]);
            if (!h.reviews.length) add('maintenance', say('조회 시각까지 이 가설에 연결된 점검 결과가 없습니다.',
                'No linked inspection by the review cutoff.'), [source.cmmsSnapshot, h.id], true, 'inspection');
            for (const r of h.reviews) {
                const verdict = local(r.outcome);
                const label = { Confirmed: '확인', Refuted: '반증', Inconclusive: '판단 보류' }[verdict];
                const change = r.removedPart && r.installedPart
                    ? ' · ' + local(r.removedPart) + ' → ' + local(r.installedPart) : '';
                add('maintenance', local(r.workOrder) + ' · ' + r.completedAt + ' · ' +
                    say('점검 결과 ' + (label ?? verdict), 'Inspection ' + verdict) + change,
                [h.id, r.review, r.workOrder, r.removedPart, r.installedPart], !['Confirmed', 'Refuted'].includes(verdict), 'inspection');
            }
        }
        const orders = source.ordersAtCapture.map(o => o.workOrder + ' (' + o.status + ')');
        if (orders.length) add('maintenance', say('측정 당시 작업지시 · ', 'Orders at capture · ') + orders.join(', '),
            [source.cmmsSnapshot, ...source.ordersAtCapture.map(o => o.id)]);
    }
    if (domains.includes('production')) {
        const p = record.production;
        const runs = p.match ? [p.match] : p.candidates;
        const ids = runs.map(r => local(r.order) + ' / ' + local(r.lot)).join(', ');
        const text = p.match ? say('생산 배정 · ', 'Assigned production · ') + ids :
            p.status === 'ambiguous' ? say('중복 배정으로 LOT 확정 불가 · 후보 ', 'Overlapping runs. Candidates ') + ids :
            p.status === 'unmatched' ? say('MES 범위 안에 일치하는 생산 배정이 없습니다.', 'No matching assignment within MES coverage.') :
                say('MES 자료 범위 밖입니다.', 'Outside MES coverage.');
        add('production', text, [p.snapshot, ...runs.flatMap(r => [r.id, r.order, r.lot])], !p.match);
    }
    if (domains.includes('spares')) {
        const { stock, peers } = record;
        const available = stock.available;
        const text = available == null ? say('가용 수량 미확인', 'Available quantity unknown') + ' (' + stock.status + ')' :
            local(stock.warehouse) + ' · ' + local(stock.item) + ' · ' +
            say('보유 ' + stock.onHand + ', 예약 ' + stock.reserved + ', 가용 ',
                'on hand ' + stock.onHand + ', reserved ' + stock.reserved + ', available ') + available + ' ' + stock.unit;
        add('spares', text, [stock.snapshot, stock.warehouse, stock.item], available == null);
        add('spares', say('동일 사양의 다른 설비 · ', 'Other same-site assets · ') +
            (peers.map(p => local(p.asset) + ' (' + local(p.installation) + ')').join(', ') ||
            say('조회된 기록 없음', 'none in the sample')),
        [record.specification, ...peers.flatMap(p => [p.asset, p.installation])], false, 'peers');
    }
    return facts;
}

module.exports = describe;
