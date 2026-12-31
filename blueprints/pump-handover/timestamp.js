'use strict';

function timestamp(value, source) {
    const date = typeof value === 'string' &&
        /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
    const ms = Date.parse(value);
    if (!date || !Number.isFinite(ms) || new Date(date[1]).toISOString().slice(0, 10) !== date[1]) {
        throw new Error('Invalid ' + source + ' timestamp');
    }
    return ms;
}

module.exports = timestamp;
