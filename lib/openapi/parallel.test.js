'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const proxyquire = require('proxyquire').noCallThru();

describe('parallel routing in the adapter entry point', () => {
    let lifecycle;
    let adapter;
    let api;
    let request;
    let create;
    beforeEach(() => {
        api = { start: sinon.stub().resolves(), stop: sinon.stub().resolves(),
            ownsState: id => typeof id === 'string' && id.startsWith('starline.0.openapi.'),
            handleStateChange: sinon.stub().resolves(), handleMessage: sinon.stub().resolves() };
        adapter = { namespace: 'starline.0', config: { login: '', password: '', legacyEnabled: true },
            log: { error: sinon.stub(), warn: sinon.stub(), info: sinon.stub(), debug: sinon.stub() },
            getState: sinon.stub(), setState: sinon.stub() };
        request = sinon.stub().returns({ on: sinon.stub(), write: sinon.stub(), end: sinon.stub() });
        create = proxyquire('../../main', {
            '@iobroker/adapter-core': { adapter: options => { lifecycle = options; return adapter; } },
            'node:https': { request },
            './lib/openapi/runtime': { OpenApiRuntime: class { constructor() { return api; } } },
        });
        create();
        lifecycle.ready();
    });
    it('routes new-state writes away from the legacy vehicle command handler', async () => {
        const state = { val: true, ack: false };
        lifecycle.stateChange('starline.0.openapi.devices.123.control.arm', state);
        sinon.assert.calledOnce(api.handleStateChange);
        sinon.assert.notCalled(adapter.getState);
        sinon.assert.notCalled(request);
    });
    it('keeps the existing command handler usable beside the new runtime', () => {
        adapter.getState.yields(null, { val: 123 });
        lifecycle.stateChange('starline.0.car.control.ign', { val: true, ack: false });
        sinon.assert.calledOnce(request);
        expect(request.firstCall.args[0].hostname).to.equal('starline-online.ru');
        sinon.assert.notCalled(api.handleStateChange);
    });
    it('contains an Open API startup failure without terminating the legacy adapter', async () => {
        api.start.rejects(new Error('simulated Open API failure'));
        lifecycle.ready();
        await new Promise(resolve => setImmediate(resolve));
        sinon.assert.calledOnce(adapter.log.warn);
        sinon.assert.notCalled(request);
    });
    it('waits for new-client shutdown before invoking the adapter unload callback', async () => {
        const release = sinon.stub();
        api.stop.returns(new Promise(resolve => { release.callsFake(() => resolve(undefined)); }));
        const callback = sinon.stub();
        lifecycle.unload(callback);
        sinon.assert.notCalled(callback);
        release();
        await new Promise(resolve => setImmediate(resolve));
        sinon.assert.calledOnce(callback);
    });
    it('also blocks legacy command writes when the legacy connection is disabled', () => {
        adapter.config.legacyEnabled = false;
        adapter.getState.yields(null, { val: 123 });
        lifecycle.stateChange('starline.0.car.control.ign', { val: true, ack: false });
        sinon.assert.notCalled(request);
    });
    it('does not start the old connection when it has explicitly been disabled', () => {
        adapter.config = { login: 'legacy', password: 'legacy', legacyEnabled: false };
        lifecycle.ready();
        sinon.assert.notCalled(request);
    });
});
