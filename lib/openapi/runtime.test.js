'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const { OpenApiRuntime } = require('./runtime');
const { OpenApiError, AuthChallenge } = require('./client');

describe('independent Open API runtime', () => {
    let adapter;
    let runtime;
    let instances;
    let values;
    let Client;
    beforeEach(() => {
        values = new Map();
        instances = [];
        Client = class {
            constructor(options) {
                this.options = options;
                this.budget = options.budget;
                this.cookie = 'slnet=test';
                this.authenticate = sinon.stub().resolves();
                this.listDevices = sinon.stub().resolves([{ device_id: 123 }]);
                this.controls = sinon.stub().resolves({ valet: {}, webasto: {} });
                this.deviceData = sinon.stub().resolves({ device_id: '123', alias: 'Test car', common: { battery: 12 }, state: { arm: false } });
                this.close = sinon.stub();
                instances.push(this);
            }
        };
        adapter = {
            namespace: 'starline.0', config: { openApiEnabled: false, login: 'legacy-login', password: 'legacy-password',
                openApiAppId: 'own-app', openApiAppSecret: 'own-secret', openApiLogin: 'own-login', openApiPassword: 'own-password',
                openApiPollInterval: 180000, openApiRequestBudget: 800 },
            getObjectAsync: sinon.stub().resolves(null), getStateAsync: sinon.stub().resolves(null),
            setObjectNotExistsAsync: sinon.stub().resolves(), extendObjectAsync: sinon.stub().resolves(),
            setStateAsync: async (id, state) => {
                expect(id).to.match(/^openapi\./);
                values.set(id, state);
            },
            subscribeStatesAsync: sinon.stub().resolves(),
            sendTo: sinon.stub(), log: { warn: sinon.stub() },
        };
    });
    afterEach(async () => { if (runtime) { await runtime.stop(); } });
    async function start(enabled = true) {
        adapter.config.openApiEnabled = enabled;
        runtime = new OpenApiRuntime(adapter, { Client });
        await runtime.start();
    }
    it('is disabled by default without constructing a client', async () => {
        await start(false);
        expect(instances).to.have.length(0);
        expect(values.get('openapi.info.authStatus').val).to.equal('DISABLED');
    });
    it('does not reuse legacy credentials when the independent login is missing', async () => {
        adapter.config.openApiLogin = '';
        await start();
        expect(instances).to.have.length(0);
        expect(values.get('openapi.info.authStatus').val).to.equal('MISSING_CREDENTIALS');
    });
    it('writes only the new namespace and stable device identifiers', async () => {
        await start();
        expect(instances[0].options.credentials.login).to.equal('own-login');
        expect(values.get('openapi.info.connection').val).to.equal(true);
        expect(values.get('openapi.devices.123.state.arm').val).to.equal(false);
        expect([...values.keys()].some(id => id.includes('Test car'))).to.equal(false);
        expect(values.has('info.connection')).to.equal(false);
    });
    it('refuses to modify an existing conflicting legacy alias', async () => {
        adapter.getObjectAsync.resolves({ native: {} });
        await start();
        expect(runtime.status).to.equal('NAMESPACE_COLLISION');
        expect(values.size).to.equal(0);
        expect(runtime.ownsState('starline.0.openapi.control.arm')).to.equal(false);
    });
    it('subscribes its own states even if the legacy connection is disabled', async () => {
        adapter.config.legacyEnabled = false;
        await start();
        sinon.assert.calledOnceWithExactly(adapter.subscribeStatesAsync, 'openapi.*');
    });
    it('does not send vehicle commands when someone writes a new control-like state', async () => {
        await start();
        await runtime.handleStateChange('starline.0.openapi.devices.123.control.arm', { val: true, ack: false });
        sinon.assert.calledOnce(instances[0].deviceData);
        sinon.assert.calledOnce(instances[0].authenticate);
    });
    it('does not poll repeatedly for acknowledged refresh states', async () => {
        await start();
        await runtime.handleStateChange('starline.0.openapi.refresh', { val: true, ack: true });
        sinon.assert.calledOnce(instances[0].deviceData);
    });
    it('pauses at MFA and can resume through the independent message handler', async () => {
        const original = Client;
        Client = class extends original {
            constructor(options) {
                super(options);
                this.authenticate.onFirstCall().rejects(new AuthChallenge('mfa'));
            }
        };
        await start();
        expect(runtime.status).to.equal('MFA_REQUIRED');
        expect(runtime.timer).to.equal(null);
        await runtime.handleMessage({ command: 'openApiAuthenticate', message: { mfaCode: '123456' }, from: 'admin.0', callback: {} });
        expect(instances[0].authenticate.secondCall.args[0]).to.deep.equal({ mfaCode: '123456', captchaCode: undefined });
        expect(adapter.sendTo.lastCall.args[2]).to.deep.equal({ result: 'CONNECTED' });
    });
    it('rejects malformed persisted quota history instead of silently resetting it', async () => {
        adapter.getStateAsync.resolves({ val: '{bad json' });
        await start();
        expect(runtime.status).to.equal('INVALID_QUOTA_HISTORY');
        expect(instances).to.have.length(0);
    });
    it('contains client failure inside the new connection status', async () => {
        const original = Client;
        Client = class extends original {
            constructor(options) { super(options); this.authenticate.rejects(new OpenApiError('USER_AUTH_FAILED')); }
        };
        await start();
        expect(runtime.status).to.equal('USER_AUTH_FAILED');
        expect(values.has('info.connection')).to.equal(false);
    });
    it('clears only its own connection and client at shutdown', async () => {
        await start();
        await runtime.stop();
        expect(values.get('openapi.info.connection').val).to.equal(false);
        sinon.assert.calledOnce(instances[0].close);
    });
});
