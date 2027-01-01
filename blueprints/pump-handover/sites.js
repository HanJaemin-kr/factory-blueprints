'use strict';

const timestamp = require('./timestamp');

function mapInput(sites, siteId, code) {
    const matches = sites.filter(s => s.siteId === siteId);
    if (matches.length !== 1) throw new Error('Unknown or ambiguous site');
    const site = matches[0];
    if (typeof code !== 'string') throw new Error('Invalid asset code');
    const assetId = Object.hasOwn(site.codes, code) ? site.codes[code] : code;
    if (!Object.hasOwn(site.points, assetId) || !Object.hasOwn(site.aasIds, assetId)) {
        throw new Error('Unknown site asset code: ' + code);
    }
    return { site, assetId, aasId: site.aasIds[assetId] };
}

// This export uses local minutes and a fixed offset. Sensor frames still require explicit zones.
function adaptWest(data) {
    const { site, stock } = data;
    const { siteId, lineId, offset } = site;
    if (!/^[+-](?:[01]\d|2[0-3]):[0-5]\d$/.test(offset)) throw new Error('Invalid site offset');
    function utc(local) {
        if (!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(local)) throw new Error('Invalid local minute');
        return new Date(timestamp(local.replace(' ', 'T') + ':00' + offset, 'site')).toISOString();
    }
    const scope = { siteId, start: utc(data.start), end: utc(data.end) };
    const assetIds = Object.keys(site.points);
    const asset = code => mapInput([site], siteId, code).assetId;
    return {
        site,
        mes: {
            ...scope, lineId, assetIds, snapshotId: 'west-mes-v1',
            runs: data.batches.map(row => ({
                runId: row.job + '-' + row.batch, orderId: row.job, lotId: row.batch,
                assetIds: [asset(row.machine)], start: utc(row.begin), end: utc(row.finish)
            }))
        },
        cmms: {
            ...scope, assetIds, snapshotId: 'west-cmms-v1',
            orders: data.repairs.map(row => ({
                workOrder: row.ticket, assetId: asset(row.machine), task: row.description, actionCode: row.actionCode,
                openedAt: utc(row.opened), startedAt: utc(row.started), completedAt: utc(row.finished)
            }))
        },
        erp: {
            siteId, warehouseId: stock.store,
            items: [{ specificationId: stock.specificationId, itemId: stock.sku, unit: 'EA' }],
            snapshots: [{
                snapshotId: 'west-stock-v1', start: scope.start, end: scope.end,
                balances: [{ itemId: stock.sku, unit: 'EA', onHand: stock.pieces,
                    reservations: [{ reservationId: stock.reservation, quantity: stock.held }] }]
            }]
        }
    };
}

const profiles = [
    { site: require('./site.json'), mes: require('./mes.json'), erp: require('./erp.json'), cmms: require('./cmms.json') },
    adaptWest(require('./factory-02.json'))
];

function validateProfiles(entries) {
    const sites = entries.map(entry => entry.site);
    const ids = new Set();
    const prefixes = new Set();
    const shells = new Set();
    for (const { site, mes, cmms, erp } of entries) {
        if (ids.has(site.siteId) || prefixes.has(site.topicPrefix)) throw new Error('Duplicate site or topic prefix');
        ids.add(site.siteId);
        prefixes.add(site.topicPrefix);
        if (mes.lineId !== site.lineId || [mes, cmms, erp].some(s => s.siteId !== site.siteId)) {
            throw new Error('Mismatched site fixture');
        }
        for (const code of Object.keys(site.codes)) {
            if (Object.hasOwn(site.points, code)) throw new Error('Alias shadows site asset');
            mapInput(sites, site.siteId, code);
        }
        for (const asset of Object.keys(site.points)) {
            const { aasId } = mapInput(sites, site.siteId, asset);
            if (!aasId || shells.has(aasId)) throw new Error('Missing or shared AAS shell');
            shells.add(aasId);
        }
    }
}

validateProfiles(profiles);
module.exports = { profiles, mapInput, adaptWest, validateProfiles };
