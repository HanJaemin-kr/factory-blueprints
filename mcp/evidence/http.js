'use strict';

const { EvidenceClient, EvidenceError } = require('../../sdk/javascript');
const { RequestError } = require('../../api/evidence/service');

function httpEvidence(port) {
    const client = new EvidenceClient({ port });
    async function request(pending) {
        try {
            return await pending;
        } catch (error) {
            if (error instanceof EvidenceError && [400, 404].includes(error.status)) {
                throw new RequestError(error.status, error.code, error.message);
            }
            throw error;
        }
    }

    return {
        list: filters => request(client.listEvents(filters)),
        get: ({ reviewAsOf, ...identity }) => request(client.getEvidence(identity, { reviewAsOf }))
    };
}

module.exports = httpEvidence;
