'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const proxyquire = require('proxyquire').noCallThru();

describe('adapter lifecycle without a StarLine connection', () => {
    let adapter;
    let lifecycle;
    let createAdapter;
    let request;

    beforeEach(() => {
        adapter = {
            config: { login: '', password: '', interval: 10000 },
            log: { debug: sinon.stub(), info: sinon.stub(), error: sinon.stub() },
            getState: sinon.stub(),
            setState: sinon.stub(),
        };
        request = sinon.stub().throws(new Error('Unexpected HTTP request in unit test'));
        createAdapter = proxyquire('./main', {
            '@iobroker/adapter-core': {
                adapter: options => {
                    lifecycle = options;
                    return adapter;
                },
            },
            'node:https': { request },
            './lib/openapi/runtime': { OpenApiRuntime: class { async start() {} ownsState() { return false; } async stop() {} } },
        });
    });

    afterEach(() => {
        sinon.assert.notCalled(request);
    });

    it('exports a factory that preserves ioBroker instance options', () => {
        expect(createAdapter).to.be.a('function');
        expect(createAdapter({ instance: 3 })).to.equal(adapter);
        expect(lifecycle.instance).to.equal(3);
        expect(lifecycle.name).to.equal('starline');
    });

    it('reports missing credentials without contacting StarLine', () => {
        createAdapter();
        lifecycle.ready();
        sinon.assert.calledOnce(adapter.log.error);
    });

    it('does not resend acknowledged control updates as vehicle commands', () => {
        createAdapter();
        lifecycle.stateChange('starline.0.car.control.ign', { val: true, ack: true });
        sinon.assert.notCalled(adapter.getState);
    });

    it('ignores deleted states and missing state identifiers', () => {
        createAdapter();
        lifecycle.stateChange('starline.0.car.control.ign', null);
        lifecycle.stateChange(null, { val: true, ack: false });
        sinon.assert.notCalled(adapter.getState);
    });

    it('ignores writes outside the control channel', () => {
        createAdapter();
        lifecycle.stateChange('starline.0.car.battery', { val: 12, ack: false });
        sinon.assert.notCalled(adapter.getState);
    });

    it('does not send a command when its device identifier is missing', () => {
        createAdapter();
        adapter.getState.yields(null, null);
        lifecycle.stateChange('starline.0.car.control.ign', { val: true, ack: false });
        sinon.assert.calledOnceWithExactly(adapter.getState, 'car.device_id', sinon.match.func);
        sinon.assert.notCalled(adapter.setState);
    });

    it('logs shutdown and invokes the unload callback exactly once', () => {
        createAdapter();
        const callback = sinon.stub();
        lifecycle.unload(callback);
        sinon.assert.calledOnceWithExactly(adapter.log.debug, 'cleaned everything up...');
        sinon.assert.calledOnceWithExactly(callback);
    });

    it('still invokes the unload callback when shutdown logging fails', () => {
        createAdapter();
        adapter.log.debug.throws(new Error('Logger unavailable'));
        const callback = sinon.stub();
        lifecycle.unload(callback);
        sinon.assert.calledOnceWithExactly(callback);
    });
});
