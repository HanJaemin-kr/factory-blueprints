'use strict';

const { parseArgs } = require('node:util');
const { basename } = require('node:path');
const { withClient } = require('../../mcp/evidence/client');
const { draft, markdown } = require('./draft');
const generate = require('./model');

async function main() {
    const string = { type: 'string' };
    const { values: args } = parseArgs({ options: {
        model: string, event: string, site: string, 'review-as-of': string, 'api-port': string,
        lang: { ...string, default: 'ko' }, json: { type: 'boolean' }, demo: { type: 'boolean' }
    } });
    if (!['en', 'ko'].includes(args.lang) || (!args.demo && (!args.model || !args.event)) ||
        (args.demo && args.model)) throw new Error('Use --event ID --model FILE.gguf [--lang ko|en] or --demo');
    const options = { eventId: args.event ?? 'demo-pump-01-0730', language: args.lang,
        siteId: args.site, reviewAsOf: args['review-as-of'] };
    const report = await withClient(args['api-port'] ? ['--api-port', args['api-port']] : [],
        (client, tools) => draft(client, tools, options, args.demo ? null : generate.bind(null, args.model)));
    if (report.status !== 'draft') {
        process.exitCode = 1;
        console.log(args.json ? JSON.stringify(report) : report.message);
        return;
    }
    if (args.model) report.model = basename(args.model);
    console.log(args.json ? JSON.stringify(report, null, 2) : markdown(report));
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 2;
});
