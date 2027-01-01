'use strict';

const categories = {
    equipment: ['설비·진단', 'Equipment'],
    operations: ['생산·정비', 'Operations'],
    knowledge: ['지식 모델', 'Knowledge'],
    ai: ['산업 AI', 'Industrial AI'],
    integration: ['개발·연동', 'Integration']
};

const fold = text => text.normalize('NFKC').toLowerCase().replace(/([가-힣])\s+(?=[가-힣])/g, '$1');
const abbreviations = new Set(['ai', 'ml', 'erp', 'mes', 'aas', 'api', 'cmms', 'mcp', 'sdk', 'llm', 'lot']);

function matches(field, word) {
    if (abbreviations.has(word)) return field.split(/[^a-z0-9]+/).includes(word);
    return field.includes(word) || field.replace(/[-_·]/g, '').includes(word);
}

function search(rows, { query = '', category = '', kind = '' } = {}) {
    const words = query.trim().split(/\s+/u).map(fold).filter(Boolean);
    return rows.filter(row => {
        if (category && category !== row.category || kind && kind !== row.kind) return false;
        const fields = [row.id, row.kind, row.script, row.category, ...categories[row.category],
            ...Object.values(row.title), ...Object.values(row.description), ...row.tags].map(fold);
        return words.every(word => fields.some(field => matches(field, word)));
    });
}

function command(row) {
    return row.script === 'start' ? 'npm start' : 'npm run ' + row.script;
}

if (typeof module !== 'undefined') module.exports = { search, categories, command };
