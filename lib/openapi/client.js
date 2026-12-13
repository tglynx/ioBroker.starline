'use strict';

const { createHash } = require('node:crypto');
const DAY = 86400000;
const hash = (algorithm, value) => createHash(algorithm).update(String(value)).digest('hex');

class OpenApiError extends Error {
    constructor(code, retryAt = 0) {
        super(code);
        this.code = code;
        this.retryAt = retryAt;
    }
}

class AuthChallenge extends OpenApiError {
    constructor(kind, image = '') {
        super(kind === 'mfa' ? 'MFA_REQUIRED' : 'CAPTCHA_REQUIRED');
        this.kind = kind;
        this.image = image;
    }
}

class RequestBudget {
    /** @param {any} options */
    constructor(options = {}) {
        this.clock = options.clock || Date.now;
        this.limit = Math.min(900, Math.max(50, Number(options.limit) || 800));
        this.history = (options.history || []).filter(t => Number.isFinite(t));
        this.persist = options.persist || (async () => {});
        this.queue = Promise.resolve();
    }
    snapshot() {
        this.history = this.history.filter(t => t > this.clock() - DAY).sort((a, b) => a - b);
        return { used: this.history.length, remaining: Math.max(0, this.limit - this.history.length) };
    }
    consume() {
        const next = this.queue.then(async () => {
            if (!this.snapshot().remaining) {
                throw new OpenApiError('QUOTA_EXHAUSTED', this.history[0] + DAY);
            }
            this.history.push(this.clock());
            // Persist before sending: restarts must not reset the local budget.
            await this.persist([...this.history]);
        });
        this.queue = next.catch(() => {});
        return next;
    }
}

class StarlineOpenApiClient {
    /** @param {any} options */
    constructor(options) {
        this.credentials = options.credentials || {};
        this.fetch = options.fetch || global.fetch;
        this.clock = options.clock || Date.now;
        this.budget = options.budget || new RequestBudget();
        this.timeout = options.timeout || 15000;
        this.appToken = '';
        this.appExpires = 0;
        this.slidToken = '';
        this.cookie = '';
        this.userId = '';
        this.sessionExpires = 0;
        this.captchaSid = '';
        this.closed = false;
        this.active = new Set();
    }
    /** @param {string} host @param {string} path @param {string} method @param {string|undefined} body @param {Record<string, string>} headers */
    async request(host, path, method = 'GET', body = undefined, headers = {}) {
        if (this.closed) {
            throw new OpenApiError('STOPPED');
        }
        await this.budget.consume();
        if (this.closed) {
            throw new OpenApiError('STOPPED');
        }
        const controller = new AbortController();
        this.active.add(controller);
        const timer = setTimeout(() => controller.abort(), this.timeout);
        try {
            const response = await this.fetch(`https://${host}${path}`, {
                method, headers: { Accept: 'application/json', ...headers },
                body, signal: controller.signal, redirect: 'error',
            });
            if (response.status === 401 || response.status === 403) {
                this.cookie = '';
                throw new OpenApiError('AUTH_REQUIRED');
            }
            if (response.status === 429) {
                throw new OpenApiError('RATE_LIMITED', this.clock() + DAY);
            }
            if (!response.ok) {
                throw new OpenApiError('HTTP_ERROR');
            }
            const charset = /charset=([^; ]+)/i.exec(response.headers.get('content-type') || '');
            const encoding = charset ? charset[1] : host === 'developer.starline.ru' ? 'iso-8859-1' : 'utf-8';
            let payload;
            try {
                payload = JSON.parse(new TextDecoder(encoding).decode(await response.arrayBuffer()));
                if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
                    throw new OpenApiError('INVALID_RESPONSE');
                }
            } catch {
                throw new OpenApiError('INVALID_RESPONSE');
            }
            return { payload, headers: response.headers };
        } catch (error) {
            if (error instanceof OpenApiError) {
                throw error;
            }
            // Do not leak request URLs, password hashes, cookies or provider bodies.
            throw new OpenApiError(this.closed ? 'STOPPED' : 'NETWORK_ERROR');
        } finally {
            clearTimeout(timer);
            this.active.delete(controller);
        }
    }
    /** @param {any} challenge */
    async authenticate(challenge = {}) {
        const c = this.credentials;
        if (![c.appId, c.appSecret, c.login, c.password].every(v => typeof v === 'string' && v.trim())) {
            throw new OpenApiError('MISSING_CREDENTIALS');
        }
        if (!this.appToken || this.appExpires <= this.clock()) {
            const query = new URLSearchParams({ appId: c.appId, secret: hash('md5', c.appSecret) });
            const code = (await this.request('id.starline.ru', `/apiV3/application/getCode?${query}`)).payload;
            if (Number(code.state) !== 1 || !code.desc?.code) {
                throw new OpenApiError('APP_AUTH_FAILED');
            }
            query.set('secret', hash('md5', c.appSecret + code.desc.code));
            const token = (await this.request('id.starline.ru', `/apiV3/application/getToken?${query}`)).payload;
            if (Number(token.state) !== 1 || !token.desc?.token) {
                throw new OpenApiError('APP_AUTH_FAILED');
            }
            this.appToken = token.desc.token;
            this.appExpires = this.clock() + 3.5 * 3600000;
        }
        const form = new URLSearchParams({ login: c.login, pass: hash('sha1', c.password) });
        if (challenge.mfaCode) {
            form.set('smsCode', String(challenge.mfaCode));
        }
        if (this.captchaSid && challenge.captchaCode) {
            form.set('captchaSid', this.captchaSid);
            form.set('captchaCode', String(challenge.captchaCode));
        }
        const user = (await this.request('id.starline.ru', '/apiV3/user/login', 'POST', form.toString(), {
            token: this.appToken, 'Content-Type': 'application/x-www-form-urlencoded',
        })).payload;
        if (user.desc?.captchaSid) {
            this.captchaSid = user.desc.captchaSid;
            let image = '';
            try {
                const url = new URL(user.desc.captchaImg);
                if (url.hostname === 'id.starline.ru' && url.pathname.startsWith('/apiV3/captcha/')) {
                    url.protocol = 'https:';
                    image = url.href;
                }
            } catch { /* Do not accept arbitrary URLs returned in an error response. */ }
            throw new AuthChallenge('captcha', image);
        }
        if (Number(user.state) === 2 || user.desc?.phone) {
            throw new AuthChallenge('mfa');
        }
        if (Number(user.state) !== 1 || !user.desc?.user_token) {
            throw new OpenApiError('USER_AUTH_FAILED');
        }
        this.slidToken = user.desc.user_token;
        this.captchaSid = '';
        await this.refreshSession();
    }
    async refreshSession() {
        const response = await this.request('developer.starline.ru', '/json/v2/auth.slid', 'POST',
            JSON.stringify({ slid_token: this.slidToken }), { 'Content-Type': 'application/json' });
        if (Number(response.payload.code) !== 200 || !response.payload.user_id) {
            throw new OpenApiError('AUTH_REQUIRED');
        }
        const cookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [response.headers.get('set-cookie') || ''];
        const cookie = cookies.map(s => /(?:^|,\s*)(slnet(?:_token)?)=([^; ,]+)/i.exec(s)).find(Boolean);
        if (!cookie) {
            throw new OpenApiError('SESSION_COOKIE_MISSING');
        }
        this.cookie = `${cookie[1]}=${cookie[2]}`;
        this.userId = String(response.payload.user_id);
        this.sessionExpires = this.clock() + 23 * 3600000;
    }
    async get(path) {
        if (!this.cookie || !this.userId) {
            throw new OpenApiError('AUTH_REQUIRED');
        }
        if (this.sessionExpires <= this.clock()) {
            await this.refreshSession();
        }
        const { payload } = await this.request('developer.starline.ru', path, 'GET', undefined, { Cookie: this.cookie });
        if ([401, 403].includes(Number(payload.code))) {
            this.cookie = '';
            throw new OpenApiError('AUTH_REQUIRED');
        }
        if (Number(payload.code) !== 200) {
            throw new OpenApiError('API_ERROR');
        }
        return payload;
    }
    async listDevices() {
        const result = await this.get(`/json/v1/user/${encodeURIComponent(this.userId)}/deviceList`);
        if (!Array.isArray(result.data?.devices)) {
            throw new OpenApiError('INVALID_DEVICE_LIST');
        }
        // Some older devices are absent from deviceList but remain available
        // through the documented Open API user_info endpoint, including shares.
        const info = await this.get(`/json/v2/user/${encodeURIComponent(this.userId)}/user_info`);
        if (!Array.isArray(info.devices) || !Array.isArray(info.shared_devices)) {
            throw new OpenApiError('INVALID_DEVICE_LIST');
        }
        const devices = new Map();
        for (const device of [...result.data.devices, ...info.devices, ...info.shared_devices]) {
            if (device && /^\d+$/.test(String(device.device_id)) && !devices.has(String(device.device_id))) {
                devices.set(String(device.device_id), device);
            }
        }
        return [...devices.values()];
    }
    async deviceData(id) {
        if (!/^\d+$/.test(String(id))) {
            throw new OpenApiError('INVALID_DEVICE_ID');
        }
        const result = await this.get(`/json/v3/device/${id}/data`);
        if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) {
            throw new OpenApiError('INVALID_DEVICE_DATA');
        }
        return result.data;
    }
    async controls(id) {
        if (!/^\d+$/.test(String(id))) {
            throw new OpenApiError('INVALID_DEVICE_ID');
        }
        return (await this.get(`/json/device/${id}/ctrls_library`)).controls || {};
    }
    close() {
        this.closed = true;
        for (const controller of this.active) {
            controller.abort();
        }
        this.cookie = this.slidToken = this.appToken = '';
    }
}

module.exports = { StarlineOpenApiClient, RequestBudget, OpenApiError, AuthChallenge, DAY };
