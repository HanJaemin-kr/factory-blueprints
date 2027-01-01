'use strict';

const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

async function withClient(args, run) {
    const transport = new StdioClientTransport({
        command: process.execPath, args: [require.resolve('./index'), ...args], stderr: 'inherit'
    });
    const client = new Client({ name: 'factory-blueprints-demo', version: '1.0.0' });
    try {
        await client.connect(transport);
        const { tools } = await client.listTools();
        return await run(client, tools);
    } finally {
        await client.close();
    }
}

module.exports = { withClient };
