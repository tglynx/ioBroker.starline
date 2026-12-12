'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const { isAxiosError } = require('axios');
const proxyquire = require('proxyquire').noCallThru();

describe('translation helper without external requests', () => {
    let request;
    let tools;

    beforeEach(() => {
        request = Object.assign(sinon.stub(), { isAxiosError });
        tools = proxyquire('./tools', { axios: { default: request } });
    });

    it('returns English text without requesting a translation', async () => {
        expect(await tools.translateText('Hello', 'en')).to.equal('Hello');
        sinon.assert.notCalled(request);
    });

    it('returns an empty translation without requesting the service', async () => {
        expect(await tools.translateText('', 'de')).to.equal('');
        sinon.assert.notCalled(request);
    });

    it('reads a successful Google translation response', async () => {
        request.resolves({ data: [[['Hallo']]] });
        expect(await tools.translateText('Hello', 'de')).to.equal('Hallo');
        sinon.assert.calledOnce(request);
    });

    it('reports an Axios rate limit as a translation rate limit', async () => {
        request.rejects(Object.assign(new Error('Too many requests'), {
            isAxiosError: true,
            response: { status: 429 },
        }));
        await expect(tools.translateText('Hello', 'de')).to.be.rejectedWith('Rate-limited by Google Translate');
    });

    it('handles a non-Axios failure without assuming an HTTP response', async () => {
        request.rejects(new Error('Network unavailable'));
        await expect(tools.translateText('Hello', 'de')).to.be.rejectedWith('Network unavailable');
    });
});
