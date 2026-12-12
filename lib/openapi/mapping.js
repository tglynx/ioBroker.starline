'use strict';

/** @type {Array<{source: string, key: string, type: string, unit?: string, role?: string, scale?: number}>} */
const fields = require('./fields.json');

function valueFor(value, type) {
    if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
        return null;
    }
    if (type === 'boolean') {
        if ([true, 1, '1', 'true'].includes(value)) {
            return true;
        }
        return [false, 0, '0', 'false'].includes(value) ? false : null;
    }
    if (type === 'number') {
        return ['number', 'string'].includes(typeof value) && Number.isFinite(Number(value)) ? Number(value) : null;
    }
    return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
}

function mapDevice(data) {
    const result = fields.map(field => {
        const source = field.source.split('.').reduce((value, part) => value?.[part], data);
        let value = valueFor(source, field.type);
        if (typeof value === 'number' && field.scale) {
            value *= field.scale;
        }
        let unit = field.unit;
        if (field.source === 'common.battery') {
            unit = data.common?.battery_type === 'volt' ? 'V' : data.common?.battery_type === 'percent' ? '%' : undefined;
        }
        return {
            key: field.key, val: value, q: value === null ? 0x02 : 0,
            common: { name: field.key, type: field.type, role: field.role || (field.type === 'boolean' ? 'indicator' : 'value'),
                ...(unit ? { unit } : {}), read: true, write: false },
        };
    });
    const rawStatus = valueFor(data.status, 'number');
    const status = rawStatus === 1 || rawStatus === 2 ? rawStatus : null;
    result.push({ key: 'online', val: status === null ? null : status === 1, q: status === null ? 2 : 0,
        common: { name: 'Device online', type: 'boolean', role: 'indicator.reachable', read: true, write: false } });
    const balance = Array.isArray(data.balance) ? data.balance.filter(entry => entry && typeof entry === 'object').map(entry => ({
        key: entry.key, state: entry.state, operator: entry.operator, currency: entry.currency, value: entry.value, ts: entry.ts,
    })) : null;
    result.push({ key: 'balance.entries', val: balance === null ? null : JSON.stringify(balance), q: balance === null ? 2 : 0,
        common: { name: 'SIM balances including currency and timestamps', type: 'string', role: 'json', read: true, write: false } });
    return result;
}

module.exports = { fields, mapDevice, valueFor };
