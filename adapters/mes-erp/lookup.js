'use strict';

const { parseArgs } = require('node:util');
const { readFileSync } = require('node:fs');
const { createAdapter, AdapterError } = require('./index');

async function main() {
    const string = { type: 'string' };
    const { values } = parseArgs({ options: { binding: string, at: string, report: string } });
    if (!values.binding || !!values.at === !!values.report) {
        throw new AdapterError('lookup', 'Use --binding FILE with either --at TIME or --report FILE');
    }
    const binding = JSON.parse(readFileSync(values.binding, 'utf8').replace(/^\uFEFF/, ''));
    const adapter = createAdapter({
        binding,
        mes: { url: process.env.FB_MES_URL, token: process.env.FB_MES_TOKEN },
        erp: { url: process.env.FB_ERP_URL, token: process.env.FB_ERP_TOKEN }
    });
    const { siteId, lineId, assetId, specificationId } = binding;
    const result = values.report
        ? await adapter.refreshReport(JSON.parse(readFileSync(values.report, 'utf8').replace(/^\uFEFF/, '')))
        : await adapter.lookup({ siteId, lineId, assetId, capturedAt: values.at }, specificationId);
    console.log(JSON.stringify(result, null, 2));
}

main().catch(error => {
    console.error(error instanceof AdapterError ? error.message : 'Check the binding JSON and CLI options');
    process.exitCode = 1;
});
