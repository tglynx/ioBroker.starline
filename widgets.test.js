'use strict';

const { expect } = require('chai');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

// Exercise the VIS callbacks without connecting to an ioBroker or a vehicle.
function widgetHarness(editMode = false) {
    const elements = new Map();
    const subscriptions = new Map();
    const commands = [];
    const retries = [];
    const absent = new Set();
    const select = selector => {
        if (!elements.has(selector)) {
            const element = {
                attrs: {}, classes: new Set(), text: undefined, handler: null,
                get length() { return absent.has(selector) ? 0 : 1; },
                find: child => select(`${selector} ${child}`),
                attr(name, value) { this.attrs[name] = value; return this; },
                html(value) { this.text = value; return this; },
                addClass(name) { this.classes.add(name); return this; },
                removeClass(name) { this.classes.delete(name); return this; },
                show() { this.attrs.visible = true; return this; },
                hide() { this.attrs.visible = false; return this; },
                click(handler) { this.handler = handler; return this; },
                animate(properties) { Object.assign(this.attrs, properties); return this; },
            };
            elements.set(selector, element);
        }
        return elements.get(selector);
    };
    const jquery = Object.assign(select, { extend: (_deep, target, source) => Object.assign(target, source) });
    const vis = {
        editMode, binds: {}, states: { bind: (id, callback) => subscriptions.set(id, callback) },
        setValue: (id, value) => commands.push([id, value]), objects: {}, views: {}, widgets: {},
    };
    vm.runInNewContext(readFileSync(join(__dirname, 'widgets/starline/js/starline.js'), 'utf8'), {
        vis, $: jquery, systemDictionary: {}, console: { log() {} },
        setTimeout: (callback, delay) => { retries.push({ callback, delay }); return retries.length; },
    });
    const dataFor = (definitions, overrides = {}) => {
        const data = {};
        for (const key of Object.keys(definitions)) {
            data[key] = `test.${key}`;
            vis.states[`${data[key]}.val`] = Object.hasOwn(overrides, key) ? overrides[key] : 0;
        }
        return data;
    };
    const update = (data, key, value) => {
        vis.states[`${data[key]}.val`] = value;
        subscriptions.get(`${data[key]}.val`)();
    };
    return { vis, select, subscriptions, commands, retries, absent, dataFor, update };
}

describe('legacy VIS widget behavior', () => {
    it('renders readings, zero values and signal/connection indicators', () => {
        const h = widgetHarness();
        const data = h.dataFor(h.vis.binds.starline.states, {
            oid_ctemp: 0, oid_etemp: -4, oid_balance: 80, oid_battery: 12.6,
            oid_gsm_lvl: 21, oid_gps_lvl: 14, oid_position_sat_qty: 8, oid_status: 1,
        });
        h.vis.binds.starline.createWidgetStatus('status', 'view', data, {});
        expect(h.select('.ctemp_value').text).to.equal(0);
        expect(h.select('.etemp_value').text).to.equal(-4);
        expect(h.select('.battery_value').text).to.equal(12.6);
        expect(h.select('.gsm-status').attrs['data-level']).to.equal(4);
        expect(h.select('.gps-status').attrs['data-level']).to.equal(3);
        expect(h.select('.menu-status').classes.has('on')).to.equal(true);
        h.update(data, 'oid_status', 2);
        expect(h.select('.menu-status').classes.has('off')).to.equal(true);
        h.update(data, 'oid_balance', 20);
        expect(h.select('.balance_icon').classes.has('blink_me')).to.equal(true);
        expect(h.commands).to.deep.equal([]);
    });

    it('shows and blinks armed alarm indicators without an out-of-scope arm variable', () => {
        const h = widgetHarness();
        const data = h.dataFor(h.vis.binds.starline.states, { oid_car_state_arm: 1, oid_alr_state_hood: 1 });
        h.vis.binds.starline.createWidgetStatus('status', 'view', data, {});
        expect(h.select('.car-hood-red').attrs.style).to.equal('opacity: 1');
        expect(h.select('.car-hood-red').classes.has('blink_me')).to.equal(true);
        h.update(data, 'oid_alr_state_hood', 0);
        expect(h.select('.car-hood-red').attrs.style).to.equal('opacity: 0');
        expect(h.select('.car-hood-red').classes.has('blink_me')).to.equal(false);
    });

    it('shows open doors without alarm blinking while disarmed', () => {
        const h = widgetHarness();
        const data = h.dataFor(h.vis.binds.starline.states, { oid_car_state_door: 1 });
        h.vis.binds.starline.createWidgetStatus('status', 'view', data, {});
        expect(h.select('.car-doors').attrs.style).to.equal('opacity: 1');
        expect(h.select('.car-doors').classes.has('blink_me')).to.equal(false);
        h.update(data, 'oid_car_state_door', 0);
        expect(h.select('.car-doors').attrs.style).to.equal('opacity: 0');
    });

    it('keeps balance and temperature request button IDs and payloads', () => {
        const h = widgetHarness();
        const data = h.dataFor(h.vis.binds.starline.states);
        h.vis.binds.starline.createWidgetStatus('status', 'view', data, {});
        h.select('li.balance').handler();
        h.select('li.ctemp, li.etemp').handler();
        expect(h.commands).to.deep.equal([[data.oid_checkballance, 1], [data.oid_checktemp, 1]]);
    });

    it('keeps control command IDs, numeric values and toggle behavior after state updates', () => {
        const h = widgetHarness();
        const data = h.dataFor(h.vis.binds.starline.control);
        h.vis.binds.starline.createWidgetControl('control', 'view', data, {});
        for (const [name, state] of [['arm', 'arm'], ['ign', 'run'], ['shock_bpass', 'shock_bpass'], ['tilt_bpass', 'tilt_bpass']]) {
            h.select(`.control-icon-${name}`).handler();
            h.update(data, `oid_car_state_${state}`, 1);
            h.select(`.control-icon-${name}`).handler();
            expect(h.commands.slice(-2)).to.deep.equal([[data[`oid_control_${name}`], 1], [data[`oid_control_${name}`], 0]]);
        }
        for (const name of ['hijack', 'poke', 'update_position', 'out']) {
            h.select(`.control-icon-${name}`).handler();
            expect(h.commands.at(-1)).to.deep.equal([data[`oid_control_${name}`], 1]);
        }
        h.select('.control-icon-valet').handler();
        h.update(data, 'oid_control_valet', 1);
        h.select('.control-icon-valet').handler();
        expect(h.commands.slice(-2)).to.deep.equal([[data.oid_control_valet, 1], [data.oid_control_valet, 0]]);
    });

    it('preserves the existing Webasto command sequence', () => {
        const h = widgetHarness();
        const data = h.dataFor(h.vis.binds.starline.control);
        h.vis.binds.starline.createWidgetControl('control', 'view', data, {});
        h.select('.control-icon-webasto').handler();
        h.update(data, 'oid_car_state_webasto', 1);
        h.select('.control-icon-webasto').handler();
        expect(h.commands).to.deep.equal([1, 1, 1, 0].map(value => [data.oid_control_webasto, value]));
    });

    it('retries missing widget containers without sending commands or subscribing early', () => {
        const h = widgetHarness();
        h.absent.add('#missing');
        h.vis.binds.starline.createWidgetStatus('missing', 'view', {}, {});
        h.vis.binds.starline.createWidgetControl('missing', 'view', {}, {});
        expect(h.retries.map(retry => retry.delay)).to.deep.equal([100, 100]);
        expect(h.subscriptions.size).to.equal(0);
        expect(h.commands).to.deep.equal([]);
    });

    it('ignores unselected state bindings', () => {
        const h = widgetHarness();
        h.vis.binds.starline.createWidgetStatus('status', 'view', { oid_alias: 'nothing_selected' }, {});
        h.vis.binds.starline.createWidgetControl('control', 'view', {}, {});
        expect(h.subscriptions.size).to.equal(0);
        expect(h.commands).to.deep.equal([]);
    });

    it('keeps editor callbacks compatible and updates only existing matching objects', () => {
        const h = widgetHarness(true);
        h.vis.views.view = { widgets: { widget: { data: {} } } };
        h.vis.widgets.widget = { data: {} };
        h.vis.objects['starline.0.car.ctemp'] = {};
        h.vis.objects['starline.0.car.control.arm'] = {};
        const widget = h.vis.binds.starline;
        expect(Array.from(widget.changeOid('widget', 'view', 'starline.0.car.alias', 'oid_alias', false))).to.deep.equal(['oid_ctemp']);
        expect(Array.from(widget.changeOid2('widget', 'view', 'starline.0.car.alias', 'oid_alias', false))).to.deep.equal(['oid_control_arm']);
        expect(h.vis.widgets.widget.data.oid_ctemp).to.equal('starline.0.car.ctemp');
        expect(h.vis.views.view.widgets.widget.data.oid_control_arm).to.equal('starline.0.car.control.arm');
    });
});
