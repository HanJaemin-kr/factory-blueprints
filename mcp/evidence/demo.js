'use strict';

const { withClient } = require('./client');

async function demo(client, tools) {
    console.log('MCP tools', tools.map(t => t.name));
    async function read(name, args) {
        const result = await client.callTool({ name, arguments: args });
        if (result.isError) throw new Error(result.content[0].text);
        return result.structuredContent;
    }
    const list = await read('list_events', { siteId: 'factory-01', assetId: 'pump-01' });
    const { siteId, idOrigin, eventId } = list.events.find(row => row.eventId === 'demo-pump-01-0730');
    const event = { siteId, idOrigin, eventId };
    const { production } = await read('get_production_context', event);
    const { stock } = await read('get_spare_context', event);
    const before = await read('get_event_evidence', event);
    const after = await read('get_diagnosis_reviews', { ...event, reviewAsOf: '2026-05-13T09:00:00Z' });
    console.log(JSON.stringify({
        event: before.event, simulated: before.simulated, capturedAt: before.capturedAt,
        production: production.match, stock, diagnosis: before.diagnosis,
        reviewsAtCapture: before.hypotheses[0].reviews,
        reviewAsOf: after.reviewAsOf, reviewsAtCutoff: after.hypotheses[0].reviews
    }, null, 2));
}

if (require.main === module) withClient(process.argv.slice(2), demo).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
