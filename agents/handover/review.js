'use strict';

const { parseArgs } = require('node:util');
const { createInterface } = require('node:readline/promises');
const { writeFileSync, existsSync } = require('node:fs');
const { basename } = require('node:path');
const { withClient } = require('../../mcp/evidence/client');
const { evidence } = require('./evaluate');
const { compose, markdown } = require('./draft');
const generate = require('./model');

async function review(reports, io, now = () => performance.now(), reverse = Math.random() < 0.5) {
    const order = reverse ? ['llm', 'template'] : ['template', 'llm'];
    const ko = reports.template.language === 'ko';
    const records = [];
    for (const mode of order) {
        const text = markdown(reports[mode]).replace(/ · (LLM|서식 예시|Template) · /, ' · ');
        const label = records.length ? 'B' : 'A';
        await io.question(label + (ko ? ' 검토 준비가 되면 Enter를 누르세요. ' : ' Press Enter when ready. '));
        const start = now();
        io.show(text);
        let decision;
        do {
            decision = (await io.question(ko ? '검토 완료 후 1 적합 / 2 수정 필요 / q 중단 > ' :
                'Finish review with 1 acceptable / 2 revise / q abort > ')).trim();
            if (decision === 'q') throw new Error('Review cancelled');
        } while (!['1', '2'].includes(decision));
        records.push({ label, mode, reviewMs: Math.round(now() - start),
            verdict: decision === '1' ? 'acceptable' : 'revise' });
    }
    const times = Object.fromEntries(records.map(r => [r.mode, r.reviewMs]));
    return { records, llmMinusTemplateMs: times.llm - times.template };
}

async function main() {
    const string = { type: 'string' };
    const { values } = parseArgs({ options: { model: string, event: string, 'review-as-of': string,
        lang: { ...string, default: 'ko' }, out: string } });
    if (!values.model || !values.event || !['ko', 'en'].includes(values.lang)) {
        throw new Error('Expected --event ID --model FILE.gguf [--lang ko|en] [--out FILE.json]');
    }
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Interactive terminal required');
    if (values.out && existsSync(values.out)) throw new Error('Choose a new output file');
    const source = await withClient([], (client, tools) => evidence(client, tools,
        { eventId: values.event, reviewAsOf: values['review-as-of'] }, values.lang));
    const reports = { template: await compose(source), llm: await compose(source, generate.bind(null, values.model)) };
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try {
        const pair = await review(reports, { question: prompt => rl.question(prompt), show: text => console.log(text) });
        const result = { event: source.summary.event, capturedAt: source.summary.capturedAt,
            reviewAsOf: source.reviewAsOf, language: source.language, model: basename(values.model),
            completedAt: new Date().toISOString(), ...pair };
        const json = JSON.stringify(result, null, 2);
        if (values.out) writeFileSync(values.out, json + '\n', { flag: 'wx' });
        console.log(json);
    } finally {
        rl.close();
    }
}

if (require.main === module) main().catch(error => {
    console.error(error.message);
    process.exitCode = 2;
});

module.exports = review;
