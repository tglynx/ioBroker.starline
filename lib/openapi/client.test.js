'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const { createHash } = require('node:crypto');
const { StarlineOpenApiClient, RequestBudget, OpenApiError, AuthChallenge, DAY } = require('./client');

const credentials = { appId: 'app-test', appSecret: 'secret-test', login: 'test@example.invalid', password: 'password-test' };
const reply = (data, headers = {}, status = 200) => new Response(JSON.stringify(data), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
});

describe('Open API client using stubbed HTTP', () => {
    let fetch;
    let client;
    beforeEach(() => {
        fetch = sinon.stub();
        client = new StarlineOpenApiClient({ credentials, fetch });
    });
    afterEach(() => client.close());

    function successfulLogin() {
        fetch.onCall(0).resolves(reply({ state: 1, desc: { code: 'code-test' } }));
        fetch.onCall(1).resolves(reply({ state: 1, desc: { token: 'app-token-test' } }));
        fetch.onCall(2).resolves(reply({ state: 1, desc: { user_token: 'user-token-test' } }));
        fetch.onCall(3).resolves(reply({ code: 200, user_id: '100' }, { 'set-cookie': 'slnet=session-test; Path=/; HttpOnly' }));
    }
    it('authenticates app and user with documented hashes and a separate session cookie', async () => {
        successfulLogin();
        await client.authenticate();
        const digest = value => createHash('md5').update(value).digest('hex');
        expect(new URL(fetch.firstCall.args[0]).searchParams.get('secret')).to.equal(digest(credentials.appSecret));
        expect(new URL(fetch.secondCall.args[0]).searchParams.get('secret')).to.equal(digest(credentials.appSecret + 'code-test'));
        const body = new URLSearchParams(fetch.thirdCall.args[1].body);
        expect(body.get('pass')).to.equal(createHash('sha1').update(credentials.password).digest('hex'));
        expect(fetch.thirdCall.args[1].headers.token).to.equal('app-token-test');
        expect(client.cookie).to.equal('slnet=session-test');
        expect(client.userId).to.equal('100');
    });
    it('never sends a request for incomplete credentials', async () => {
        client.credentials = { ...credentials, appSecret: '' };
        await expect(client.authenticate()).to.be.rejectedWith('MISSING_CREDENTIALS');
        sinon.assert.notCalled(fetch);
    });
    it('stops at MFA and can continue without creating another app token', async () => {
        successfulLogin();
        fetch.onCall(2).resolves(reply({ state: 2, desc: { phone: '***60' } }));
        await expect(client.authenticate()).to.be.rejectedWith('MFA_REQUIRED');
        fetch.onCall(3).resolves(reply({ state: 1, desc: { user_token: 'user-token-test' } }));
        fetch.onCall(4).resolves(reply({ code: 200, user_id: '100' }, { 'set-cookie': 'slnet=session-test; Path=/' }));
        await client.authenticate({ mfaCode: '123456' });
        expect(new URLSearchParams(fetch.getCall(3).args[1].body).get('smsCode')).to.equal('123456');
        expect(fetch.callCount).to.equal(5);
    });
    it('keeps the CAPTCHA sid in memory and only exposes a StarLine HTTPS image URL', async () => {
        successfulLogin();
        fetch.onCall(2).resolves(reply({ state: 0, desc: { captchaSid: 'sid-test', captchaImg: 'http://id.starline.ru/apiV3/captcha/test' } }));
        try {
            await client.authenticate();
            throw new Error('Expected challenge');
        } catch (error) {
            if (!(error instanceof AuthChallenge)) { throw error; }
            expect(error.code).to.equal('CAPTCHA_REQUIRED');
            expect(error.image).to.equal('https://id.starline.ru/apiV3/captcha/test');
        }
        fetch.onCall(3).resolves(reply({ state: 1, desc: { user_token: 'user-token-test' } }));
        fetch.onCall(4).resolves(reply({ code: 200, user_id: '100' }, { 'set-cookie': 'slnet=session-test' }));
        await client.authenticate({ captchaCode: 'abcd' });
        const form = new URLSearchParams(fetch.getCall(3).args[1].body);
        expect(form.get('captchaSid')).to.equal('sid-test');
        expect(form.get('captchaCode')).to.equal('abcd');
    });
    it('does not forward arbitrary CAPTCHA URLs to the admin UI', async () => {
        successfulLogin();
        fetch.onCall(2).resolves(reply({ state: 0, desc: { captchaSid: 'sid', captchaImg: 'https://other.invalid/image' } }));
        try { await client.authenticate(); throw new Error('Expected challenge'); } catch (error) {
            if (!(error instanceof AuthChallenge)) { throw error; }
            expect(error.image).to.equal('');
        }
    });
    it('does not retry rejected app credentials', async () => {
        fetch.resolves(reply({ state: 0, desc: { message: 'Error secret' } }));
        await expect(client.authenticate()).to.be.rejectedWith('APP_AUTH_FAILED');
        sinon.assert.calledOnce(fetch);
    });
    it('rejects a login without a usable session cookie', async () => {
        successfulLogin();
        fetch.onCall(3).resolves(reply({ code: 200, user_id: '100' }));
        await expect(client.authenticate()).to.be.rejectedWith('SESSION_COOKIE_MISSING');
    });
    it('combines official device inventories and never mixes website cookies into requests', async () => {
        client.cookie = 'slnet=independent'; client.userId = '100'; client.sessionExpires = Date.now() + DAY;
        fetch.onCall(0).resolves(reply({ code: 200, data: { devices: [{ device_id: 123 }, null, { device_id: '../bad' }] } }));
        fetch.onCall(1).resolves(reply({ code: 200, devices: [], shared_devices: [] }));
        expect(await client.listDevices()).to.deep.equal([{ device_id: 123 }]);
        expect(fetch.firstCall.args[0]).to.equal('https://developer.starline.ru/json/v1/user/100/deviceList');
        expect(fetch.secondCall.args[0]).to.equal('https://developer.starline.ru/json/v2/user/100/user_info');
        expect(fetch.firstCall.args[1].headers.Cookie).to.equal('slnet=independent');
        expect(fetch.secondCall.args[1].headers.Cookie).to.equal('slnet=independent');
    });
    it('discovers older owned and shared devices when the modern inventory is empty', async () => {
        client.cookie = 'slnet=x'; client.userId = '100'; client.sessionExpires = Date.now() + DAY;
        fetch.onCall(0).resolves(reply({ code: 200, data: { devices: [] } }));
        fetch.onCall(1).resolves(reply({ code: 200, devices: [{ device_id: 123 }],
            shared_devices: [null, { device_id: '456' }, { device_id: '../bad' }] }));
        expect(await client.listDevices()).to.deep.equal([{ device_id: 123 }, { device_id: '456' }]);
    });
    it('keeps devices from both inventories and deduplicates numeric IDs', async () => {
        client.cookie = 'slnet=x'; client.userId = '100'; client.sessionExpires = Date.now() + DAY;
        fetch.onCall(0).resolves(reply({ code: 200, data: { devices: [{ device_id: 123, alias: 'modern' }] } }));
        fetch.onCall(1).resolves(reply({ code: 200, devices: [{ device_id: '123' }, { device_id: 456 }],
            shared_devices: [{ device_id: 456 }, { device_id: 789 }] }));
        expect(await client.listDevices()).to.deep.equal([{ device_id: 123, alias: 'modern' }, { device_id: 456 }, { device_id: 789 }]);
    });
    it('does not silently ignore malformed owned or shared device inventories', async () => {
        client.cookie = 'slnet=x'; client.userId = '100'; client.sessionExpires = Date.now() + DAY;
        fetch.onCall(0).resolves(reply({ code: 200, data: { devices: [] } }));
        fetch.onCall(1).resolves(reply({ code: 200, devices: [] }));
        await expect(client.listDevices()).to.be.rejectedWith('INVALID_DEVICE_LIST');
    });
    it('does not turn a malformed device list into a successful empty list', async () => {
        client.cookie = 'slnet=x'; client.userId = '100'; client.sessionExpires = Date.now() + DAY;
        fetch.resolves(reply({ code: 200, data: {} }));
        await expect(client.listDevices()).to.be.rejectedWith('INVALID_DEVICE_LIST');
    });
    it('invalidates an expired session instead of repeatedly using it', async () => {
        client.cookie = 'slnet=x'; client.userId = '100'; client.sessionExpires = Date.now() + DAY;
        fetch.resolves(reply({ code: 401 }));
        await expect(client.listDevices()).to.be.rejectedWith('AUTH_REQUIRED');
        expect(client.cookie).to.equal('');
    });
    it('does not leak URLs or provider errors containing credentials', async () => {
        fetch.rejects(new Error('secret-test password-test https://id.starline.ru/?secret=hash'));
        await expect(client.authenticate()).to.be.rejectedWith(/^NETWORK_ERROR$/);
    });
    it('stops before using a nonnumeric device identifier', async () => {
        await expect(client.deviceData('../123')).to.be.rejectedWith('INVALID_DEVICE_ID');
        sinon.assert.notCalled(fetch);
    });
    it('returns a quota error on HTTP 429', async () => {
        fetch.resolves(reply({}, {}, 429));
        await expect(client.authenticate()).to.be.rejectedWith('RATE_LIMITED');
    });
    it('rejects calls after shutdown without any network traffic', async () => {
        client.close();
        await expect(client.request('id.starline.ru', '/test')).to.be.rejectedWith('STOPPED');
        sinon.assert.notCalled(fetch);
    });
});

describe('persistent request budget', () => {
    it('blocks requests at the rolling limit even after restoration', async () => {
        const now = 2 * DAY;
        const persist = sinon.stub().resolves();
        const budget = new RequestBudget({ clock: () => now, limit: 50, history: Array(49).fill(now - 1000), persist });
        await budget.consume();
        await expect(budget.consume()).to.be.rejectedWith('QUOTA_EXHAUSTED');
        expect(budget.snapshot().used).to.equal(50);
        sinon.assert.calledOnce(persist);
    });
    it('expires old requests without resetting to a calendar day', async () => {
        const now = 2 * DAY;
        const budget = new RequestBudget({ clock: () => now, history: [now - DAY, now - 1] });
        expect(budget.snapshot().used).to.equal(1);
    });
    it('does not reset request accounting if the system clock moves backwards', () => {
        const budget = new RequestBudget({ clock: () => DAY, history: [DAY + 1000] });
        expect(budget.snapshot().used).to.equal(1);
    });
    it('does not exceed the limit when callers request concurrently', async () => {
        const budget = new RequestBudget({ limit: 50, history: Array(49).fill(Date.now()) });
        const result = await Promise.allSettled([budget.consume(), budget.consume()]);
        expect(result.filter(r => r.status === 'fulfilled')).to.have.length(1);
    });
    it('does not send a request if quota persistence fails', async () => {
        const fetch = sinon.stub();
        const budget = new RequestBudget({ persist: async () => { throw new OpenApiError('PERSIST_FAILED'); } });
        const client = new StarlineOpenApiClient({ credentials, fetch, budget });
        await expect(client.authenticate()).to.be.rejectedWith('PERSIST_FAILED');
        sinon.assert.notCalled(fetch);
    });
});
