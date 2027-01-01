'use strict';

const { execFile } = require('node:child_process');
const { extname, resolve, dirname } = require('node:path');
const { statSync } = require('node:fs');
const { runAnalyzer } = require('../contracts/analyzer');
const { exampleInput } = require('../contracts/analyzer/demo');

// This launches trusted local code with the caller's permissions. It is not a sandbox.
function externalAnalyzer(file, { timeout = 10000 } = {}) {
    const entry = resolve(file);
    const ext = extname(entry);
    if (!['.js', '.cjs', '.mjs', '.py'].includes(ext) || !statSync(entry).isFile()) {
        throw new Error('Expected a JavaScript or Python entry file');
    }
    const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
    const command = ext === '.py' ? python : process.execPath;
    const args = ext === '.py' ? ['-B', '-X', 'utf8', entry] : [entry];
    return input => new Promise((resolveResult, reject) => {
        let writeError;
        const child = execFile(command, args, {
            cwd: dirname(entry), timeout, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024, windowsHide: true
        }, (error, stdout) => {
            if (error) return reject(new Error(error.killed ? 'Analyzer timed out or killed' :
                'Analyzer process failed (' + (error.code ?? error.signal) + ')'));
            try {
                const result = JSON.parse(stdout);
                if (writeError) return reject(new Error('Analyzer closed input early'));
                resolveResult(result);
            } catch {
                reject(new Error('Expected one JSON document on stdout'));
            }
        });
        // A failing program may exit before it consumes the entire input.
        child.stdin.on('error', error => {
            writeError = error;
        });
        child.stdin.end(JSON.stringify(input) + '\n');
    });
}

async function checkAnalyzer(adapter) {
    const scenarios = [];
    let identity;
    const units = new Map();
    for (const scenario of ['baseline', 'impacts']) {
        try {
            const input = await exampleInput(scenario);
            const result = await runAnalyzer(input, adapter);
            const { analyzer, status, metrics, findings, warnings } = result;
            identity ??= { ...analyzer };
            if (identity.id !== analyzer.id || identity.version !== analyzer.version) {
                throw new Error('Analyzer identity changed between scenarios');
            }
            if (status === 'ok' && !Object.keys(metrics).length && !findings.length) {
                throw new Error('Successful result needs a metric or finding');
            }
            for (const [key, metric] of Object.entries(metrics)) {
                if (units.has(key) && units.get(key) !== metric.unit) throw new Error('Unit changed for ' + key);
                units.set(key, metric.unit);
            }
            scenarios.push({ scenario, status, metrics, findings: findings.length, warnings: warnings.length });
        } catch (error) {
            throw new Error(scenario + ': ' + error.message, { cause: error });
        }
    }
    if (!scenarios.some(s => s.status === 'ok')) throw new Error('Analyzer unavailable for both samples');
    return { analyzer: identity, scenarios };
}

module.exports = { externalAnalyzer, checkAnalyzer };
