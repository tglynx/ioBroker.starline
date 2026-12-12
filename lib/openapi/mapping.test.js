'use strict';

const { expect } = require('chai');
const { mapDevice, valueFor } = require('./mapping');

describe('Open API state mapping', () => {
    const field = (data, key) => {
        const result = mapDevice(data).find(entry => entry.key === key);
        if (!result) { throw new Error('Missing mapped field'); }
        return result;
    };
    it('preserves actual zero values and false states', () => {
        expect(field({ common: { battery: 0 } }, 'common.battery').val).to.equal(0);
        expect(field({ state: { arm: false } }, 'state.arm').val).to.equal(false);
        expect(field({ state: { arm: false } }, 'state.arm').q).to.equal(0);
    });
    it('marks missing values unknown instead of reporting zero or off', () => {
        expect(field({}, 'common.battery')).to.include({ val: null, q: 2 });
        expect(field({}, 'state.arm')).to.include({ val: null, q: 2 });
    });
    it('does not coerce arrays, booleans or blank strings into measurements', () => {
        expect(valueFor([], 'number')).to.equal(null);
        expect(valueFor(false, 'number')).to.equal(null);
        expect(valueFor(' ', 'number')).to.equal(null);
    });
    it('uses the v3 longitude/latitude mapping and millisecond timestamps', () => {
        const data = { position: { x: '8.5', y: '48.1', ts: 1700000000 } };
        expect(field(data, 'position.longitude').val).to.equal(8.5);
        expect(field(data, 'position.latitude').val).to.equal(48.1);
        expect(field(data, 'position.ts').val).to.equal(1700000000000);
    });
    it('does not label a beacon percentage as battery voltage', () => {
        expect(field({ common: { battery: 70, battery_type: 'percent' } }, 'common.battery').common.unit).to.equal('%');
        expect(field({ common: { battery: 12, battery_type: 'volt' } }, 'common.battery').common.unit).to.equal('V');
        expect(field({ common: { battery: 12 } }, 'common.battery').common).not.to.have.property('unit');
    });
    it('does not report an undocumented online status as offline', () => {
        expect(field({ status: 0 }, 'online')).to.include({ val: null, q: 2 });
    });
    it('marks a missing balance unknown after a previous result', () => {
        expect(field({}, 'balance.entries')).to.include({ val: null, q: 2 });
    });
    it('never exposes unknown fields or authentication secrets as states', () => {
        const result = mapDevice({ skey: 'private', cookie: 'private', password: 'private', common: { ctemp: 18 } });
        expect(result.some(entry => /skey|password|cookie/.test(entry.key))).to.equal(false);
        expect(JSON.stringify(result)).not.to.include('private');
    });
    it('keeps SIM balance values and their currency together', () => {
        const data = { balance: [{ key: 'active', value: 0, currency: 'EUR', token: 'private' }] };
        const balances = JSON.parse(String(field(data, 'balance.entries').val));
        expect(balances[0]).to.include({ key: 'active', value: 0, currency: 'EUR' });
        expect(balances[0]).not.to.have.property('token');
    });
});
