'use strict';

const { createHash } = require('node:crypto');
const { StarlineOpenApiClient, RequestBudget, OpenApiError, AuthChallenge, DAY } = require('./client');
const { mapDevice } = require('./mapping');

class OpenApiRuntime {
    /** @param {any} adapter @param {any} options */
    constructor(adapter, options = {}) {
        this.adapter = adapter;
        this.options = options;
        this.clock = options.clock || Date.now;
        this.Client = options.Client || StarlineOpenApiClient;
        this.enabled = adapter.config.openApiEnabled === true;
        this.owned = false;
        this.stopped = false;
        this.busy = false;
        this.status = 'DISABLED';
        this.challengeImage = '';
        this.devices = [];
        this.definitions = new Map();
        this.client = null;
        this.timer = null;
        this.discoveryAt = 0;
        this.retryDelay = 60000;
    }
    ownsState(id) {
        return this.owned && typeof id === 'string' && id.startsWith(`${this.adapter.namespace}.openapi.`);
    }
    async state(key, value, type = 'string', role = 'text', q = 0, common = {}) {
        if (this.stopped && key !== 'info.connection') { return; }
        const id = `openapi.${key}`;
        const parts = id.split('.');
        for (let i = 2; i < parts.length; i++) {
            const parent = parts.slice(0, i).join('.');
            if (!this.definitions.has(parent)) {
                await this.adapter.setObjectNotExistsAsync(parent, { type: 'channel', common: { name: parts[i - 1] }, native: {} });
                this.definitions.set(parent, 'channel');
            }
        }
        const definition = { name: key, type, role, read: true, write: false, ...common };
        const signature = JSON.stringify(definition);
        if (this.definitions.get(id) !== signature) {
            await this.adapter.extendObjectAsync(id, { type: 'state', common: definition, native: {} });
            this.definitions.set(id, signature);
        }
        await this.adapter.setStateAsync(id, { val: value, ack: true, q });
    }
    async setStatus(status) {
        this.status = status;
        await this.state('info.authStatus', status);
        await this.state('info.connection', status === 'CONNECTED', 'boolean', 'indicator.connected');
        await this.state('info.lastError', ['CONNECTED', 'DISABLED', 'CONNECTING'].includes(status) ? '' : status);
    }
    async start() {
        const root = await this.adapter.getObjectAsync('openapi');
        if (this.stopped) { return; }
        if (root && root.native?.openApiNamespace !== 1) {
            this.status = 'NAMESPACE_COLLISION';
            this.adapter.log.warn('Open API: NAMESPACE_COLLISION; existing states were not modified.');
            return;
        }
        await this.adapter.setObjectNotExistsAsync('openapi', {
            type: 'channel', common: { name: 'Official StarLine Open API' }, native: { openApiNamespace: 1 },
        });
        this.owned = true;
        await this.adapter.subscribeStatesAsync('openapi.*');
        await this.state('info.enabled', this.enabled, 'boolean', 'indicator');
        await this.state('refresh', false, 'boolean', 'button', 0, { name: 'Refresh Open API data', write: true });
        if (!this.enabled) {
            await this.setStatus('DISABLED');
            return;
        }
        const config = this.adapter.config;
        const credentials = { appId: config.openApiAppId, appSecret: config.openApiAppSecret,
            login: config.openApiLogin, password: config.openApiPassword };
        if (!Object.values(credentials).every(v => typeof v === 'string' && v.trim())) {
            await this.setStatus('MISSING_CREDENTIALS');
            return;
        }
        const accountKey = createHash('sha256').update(credentials.login.trim().toLowerCase()).digest('hex');
        const previous = await this.adapter.getStateAsync('openapi.info.requestHistory');
        let history = [];
        if (previous?.val) {
            try {
                const stored = JSON.parse(String(previous.val));
                if (stored.accountKey === accountKey) {
                    if (!Array.isArray(stored.timestamps) || !stored.timestamps.every(Number.isFinite)) {
                        throw new Error('Invalid quota history');
                    }
                    history = stored.timestamps;
                }
            } catch {
                await this.setStatus('INVALID_QUOTA_HISTORY');
                return;
            }
        }
        const budget = new RequestBudget({ clock: this.clock, history, limit: config.openApiRequestBudget,
            persist: async timestamps => {
                await this.state('info.requestHistory', JSON.stringify({ accountKey, timestamps }), 'string', 'json');
                await this.state('info.requestsLast24h', timestamps.length, 'number', 'value');
            } });
        this.client = new this.Client({ credentials, budget, clock: this.clock, fetch: this.options.fetch });
        await this.authenticate();
    }
    async authenticate(challenge = {}) {
        if (!this.client || this.stopped || this.busy) {
            return this.status;
        }
        this.busy = true;
        try {
            await this.setStatus('CONNECTING');
            await this.client.authenticate(challenge);
            this.challengeImage = '';
            await this.pollData();
            this.schedule();
        } catch (error) {
            await this.failure(error);
        } finally {
            this.busy = false;
        }
        return this.status;
    }
    async pollData() {
        if (this.clock() >= this.discoveryAt) {
            this.devices = await this.client.listDevices();
            this.discoveryAt = this.clock() + 6 * 3600000;
            await this.state('info.deviceCount', this.devices.length, 'number', 'value');
        }
        for (const device of this.devices) {
            const id = String(device.device_id);
            const data = await this.client.deviceData(id);
            if (this.stopped) {
                return;
            }
            for (const field of mapDevice(data)) {
                await this.state(`devices.${id}.${field.key}`, field.val, field.common.type,
                    field.common.role, field.q, field.common);
            }
            await this.state(`devices.${id}.lastUpdate`, this.clock(), 'number', 'value.time');
        }
        if (!this.stopped) {
            await this.state('info.lastUpdate', this.clock(), 'number', 'value.time');
            const budget = this.client.budget.snapshot();
            await this.state('info.quotaRemaining', budget.remaining, 'number', 'value');
            await this.setStatus('CONNECTED');
            this.retryDelay = 60000;
        }
    }
    schedule(delay = 0) {
        if (this.stopped || !this.client) {
            return;
        }
        if (this.timer) { clearTimeout(this.timer); }
        const configured = Number(this.adapter.config.openApiPollInterval) || 180000;
        const budgetInterval = Math.ceil(DAY * Math.max(1, this.devices.length) / (this.client.budget.limit - 20));
        this.timer = setTimeout(() => { void this.refresh().catch(() => this.adapter.log.warn('Open API: POLL_ERROR')); }, Math.max(delay, configured, 90000, budgetInterval));
    }
    async refresh() {
        if (this.busy || this.stopped || !this.client || this.status !== 'CONNECTED') {
            return;
        }
        this.busy = true;
        try {
            await this.pollData();
            this.schedule();
        } catch (error) {
            await this.failure(error);
        } finally {
            this.busy = false;
        }
    }
    async failure(error) {
        if (this.stopped) {
            return;
        }
        if (this.timer) { clearTimeout(this.timer); }
        const code = error instanceof OpenApiError ? error.code : 'INTERNAL_ERROR';
        if (error instanceof AuthChallenge) {
            this.challengeImage = error.image;
        }
        await this.setStatus(code);
        this.adapter.log.warn(`Open API: ${code}`);
        // Login failures and challenges require an explicit user action, not retry loops.
        if (['QUOTA_EXHAUSTED', 'RATE_LIMITED'].includes(code)) {
            this.timer = setTimeout(() => { void this.authenticate().catch(() => this.adapter.log.warn('Open API: AUTH_ERROR')); }, Math.max(60000, error.retryAt - this.clock()));
        } else if (['NETWORK_ERROR', 'HTTP_ERROR'].includes(code) && this.client?.cookie) {
            this.timer = setTimeout(() => { this.status = 'CONNECTED'; void this.refresh().catch(() => this.adapter.log.warn('Open API: POLL_ERROR')); }, this.retryDelay);
            this.retryDelay = Math.min(600000, this.retryDelay * 2);
        }
    }
    async handleStateChange(id, state) {
        if (this.ownsState(id) && state && !state.ack && id.endsWith('.openapi.refresh') && state.val === true) {
            await this.state('refresh', false, 'boolean', 'button', 0, { name: 'Refresh Open API data', write: true });
            await this.refresh();
        }
    }
    async handleMessage(message) {
        if (!message?.command?.startsWith('openApi') || !message.callback) {
            return;
        }
        let result;
        if (message.command === 'openApiStatus') {
            result = { text: `${this.status}; devices: ${this.devices.length}` };
        } else if (message.command === 'openApiCaptcha') {
            result = this.challengeImage ? { openUrl: this.challengeImage } : { error: 'NO_CAPTCHA' };
        } else if (message.command === 'openApiAuthenticate') {
            const status = await this.authenticate({ mfaCode: message.message?.mfaCode, captchaCode: message.message?.captchaCode });
            result = status === 'CONNECTED' ? { result: status } : { error: status };
        } else {
            result = { error: 'UNKNOWN_COMMAND' };
        }
        this.adapter.sendTo(message.from, message.command, result, message.callback);
    }
    async stop() {
        if (this.stopped) { return; }
        this.stopped = true;
        if (this.timer) { clearTimeout(this.timer); }
        this.client?.close();
        if (this.owned) {
            await this.state('info.connection', false, 'boolean', 'indicator.connected');
        }
    }
}

module.exports = { OpenApiRuntime };
