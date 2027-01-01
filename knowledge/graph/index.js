'use strict';

const { replayFrames } = require('../../blueprints/pump-handover/offline');
const { reference } = require('../core');
const terms = require('../core.json');
const { buildGraph, turtle } = require('./build');
const query = require('./query');

const frames = [
    { eventId: 'demo-pump-01-0730', capturedAt: '2026-05-12T07:30:00Z' },
    { eventId: 'west', siteId: 'factory-02', asset: 'B-P07', capturedAt: '2026-05-12T03:00:00-05:00' },
    { eventId: 'motor-nde', asset: 'motor-01', point: 'motor-nde-radial', capturedAt: '2026-05-12T08:00:00Z' },
    { eventId: 'lot-change', capturedAt: '2026-05-12T08:30:00Z' },
    { eventId: 'gap', capturedAt: '2026-05-12T09:15:00Z' },
    { eventId: 'overlap', capturedAt: '2026-05-12T09:45:00Z' },
    { eventId: 'demo-completed', capturedAt: '2026-05-13T09:00:00Z', scenario: 'baseline' }
];

function eventRef(frame) {
    return reference(terms, 'event', { idOrigin: 'publisher', siteId: frame.siteId ?? 'factory-01', eventId: frame.eventId });
}

async function main(args) {
    if (args.length > 2) throw new Error('Expected [eventId] [reviewAsOf]');
    const [id = frames[0].eventId, asOf] = args;
    if (id === '--list') return console.table(frames.map(frame => ({
        siteId: 'factory-01', asset: 'pump-01', scenario: 'impacts', ...frame
    })));
    const frame = frames.find(f => f.eventId === id);
    if (!frame && id !== '--turtle') throw new Error('Use --list to see available event IDs');
    const graph = await buildGraph(await replayFrames(frames));
    if (id === '--turtle') return process.stdout.write(await turtle(graph));
    console.log(JSON.stringify(query(graph, eventRef(frame), asOf), null, 2));
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});

module.exports = { buildGraph, query, frames, eventRef, turtle };
