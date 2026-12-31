'use strict';

const fs = require('node:fs');
const path = require('node:path');

const userDir = path.join(__dirname, '.runtime');
const flowFile = path.join(userDir, 'flows.json');
fs.mkdirSync(userDir, { recursive: true });
if (!fs.existsSync(flowFile)) {
    fs.copyFileSync(path.join(__dirname, 'blueprints', 'pump-handover', 'flows.json'), flowFile);
}

module.exports = {
    functionGlobalContext: {
        ...(process.env.BLUEPRINT_INFLUX_URL ? {
            storeReport: require('./blueprints/pump-handover/influx')().store
        } : {}),
        ...(process.env.BASYX_URL ? {
            readBasyx: require('./blueprints/pump-handover/basyx')(process.env.BASYX_URL)
        } : {})
    },
    userDir,
    flowFile,
    uiHost: '127.0.0.1',
    uiPort: Number(process.env.BLUEPRINT_PORT || 1888),
    externalModules: {
        palette: { allowInstall: false, allowUpload: false },
        modules: { allowInstall: false }
    },
    nodesDir: path.join(__dirname, 'node_modules', 'node-red-contrib-vibration')
};
