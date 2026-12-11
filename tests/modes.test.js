import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, writeFileSync, chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MIN_DUTY, sanitizeCurve} from '../lianli-fan-control@psantoss26/lib/curves.js';
import {MODES, ROLES, DEFAULTS, curveName, findTargets, readCurves, writeCurves,
    applyMode, activeMode, configuredMode, cpuTempCommand} from '../lianli-fan-control@psantoss26/lib/modes.js';

const devices = [
    {device_id: 'wireless:a', has_fan: true, has_pump: false},
    {device_id: 'wireless:b', has_fan: true, has_pump: false},
    {device_id: 'hid:aio', has_fan: true, has_pump: true},
];
const base = () => ({default_fps: 30, fan_curves: [], fans: null});

test('los valores de serie ya cumplen los mínimos', () => {
    for (const mode of MODES) {
        for (const role of ROLES) {
            assert.deepEqual(sanitizeCurve(role, DEFAULTS[mode][role]), DEFAULTS[mode][role]);
            assert.ok(DEFAULTS[mode][role][0][1] >= MIN_DUTY[role]);
        }
    }
});

test('separa los packs de la líquida', () => {
    assert.deepEqual(findTargets(devices), {packs: ['wireless:a', 'wireless:b'], aio: 'hid:aio'});
});

test('aplicar un modo: todas las curvas siguen la temperatura de la CPU', () => {
    const config = applyMode(base(), devices, 'silent');
    assert.equal(config.fan_curves.length, MODES.length * ROLES.length);
    for (const curve of config.fan_curves) {
        assert.deepEqual(curve.temp_source, {type: 'command', cmd: cpuTempCommand()});
        assert.equal(curve.temp_command, cpuTempCommand());
    }
    const speeds = Object.fromEntries(config.fans.speeds.map(g => [g.device_id, g.speeds]));
    assert.deepEqual(speeds['wireless:a'], Array(4).fill(curveName('silent', 'packs')));
    // La líquida va en `aio`: en `fans.speeds` el daemon la movería al reiniciar.
    assert.equal(speeds['hid:aio'], undefined);
    assert.equal(config.aio['hid:aio'].pump_speed, curveName('silent', 'pump'));
    assert.deepEqual(config.aio['hid:aio'].fan_speeds,
        [curveName('silent', 'aioFan'), 0, 0, 0]);
    assert.equal(config.default_fps, 30);
    assert.equal(activeMode(config, devices), 'silent');
});

test('cambiar de modo no pierde curvas ajenas ni grupos de otros equipos', () => {
    const config = base();
    config.fan_curves = [{name: 'mía', curve: [[1, 2]]}];
    config.fans = {speeds: [{device_id: 'otro', speeds: [1, 1, 1, 1]}], hysteresis_temp: 4};
    const next = applyMode(applyMode(config, devices, 'silent'), devices, 'performance');
    assert.ok(next.fan_curves.some(c => c.name === 'mía'));
    assert.equal(next.fan_curves.length, 1 + MODES.length * ROLES.length);
    assert.equal(next.fans.speeds.length, 3);
    assert.equal(next.fans.hysteresis_temp, 4);
    assert.equal(activeMode(next, devices), 'performance');
    assert.equal(config.fan_curves.length, 1, 'no muta la entrada');
});

test('tras la migración del daemon se cambia de modo sin dejar dos órdenes', () => {
    const config = base();
    config.fans = {speeds: [{device_id: 'hid:aio', speeds: [0, 0, 0, 0]}]};
    config.aio = {'hid:aio': {pump_speed: 'x', fan_speeds: [0, 0, 0, 0], brightness: 40}};
    const next = applyMode(config, devices, 'silent');
    assert.ok(!next.fans.speeds.some(g => g.device_id === 'hid:aio'));
    assert.equal(next.aio['hid:aio'].brightness, 40);
    assert.equal(activeMode(next, devices), 'silent');
});

test('una curva guardada no válida se sustituye por la de serie', () => {
    const config = base();
    config.fan_curves = [{name: curveName('silent', 'pump'), curve: [[30, 70]]}];
    assert.deepEqual(readCurves(config).silent.pump, DEFAULTS.silent.pump);
});

test('sin configurar no hay modo activo', () => {
    assert.equal(activeMode(base(), devices), null);
});

test('las curvas editadas se guardan saneadas y se conservan al cambiar de modo', () => {
    const curves = readCurves(base());
    assert.deepEqual(curves.balanced.pump, DEFAULTS.balanced.pump);
    curves.balanced.pump = [[30, 5], [45, 90]];
    const saved = applyMode(writeCurves(base(), devices, curves), devices, 'balanced');
    assert.deepEqual(readCurves(saved).balanced.pump, [[30, 60], [45, 90]]);
});

test('sin líquida o sin packs no se aplica nada', () => {
    assert.throws(() => applyMode(base(), devices.slice(0, 2), 'silent'), /líquida/);
    assert.throws(() => applyMode(base(), devices.slice(2), 'silent'), /packs/);
});

function runCommand(cpuMilli) {
    const dir = mkdtempSync(join(tmpdir(), 'gfc-'));
    mkdirSync(join(dir, 'hwmon0'));
    writeFileSync(join(dir, 'hwmon0/name'), cpuMilli === null ? 'otro\n' : 'k10temp\n');
    writeFileSync(join(dir, 'hwmon0/temp1_input'), `${cpuMilli ?? 0}\n`);
    return execFileSync('sh', ['-c', cpuTempCommand(dir)], {stdio: 'pipe'}).toString().trim();
}

test('el comando da la temperatura de la CPU en grados', () => {
    assert.equal(runCommand(71500), '71');
});

test('si falta el sensor el comando falla (el daemon pone 100 %)', () => {
    assert.throws(() => runCommand(null));
    assert.throws(() => runCommand('x'));
});

test('las curvas guardadas en grados de líquido se pasan a grados de CPU una sola vez', () => {
    const old = base();
    old.fan_curves = [{
        name: curveName('balanced', 'pump'),
        temp_source: {type: 'wireless_coolant', device_id: 'hid:aio'},
        curve: [[30, 89], [36, 95], [50, 100]],
    }];
    const expected = [[40, 89], [54, 95], [85, 100]];
    assert.deepEqual(readCurves(old).balanced.pump, expected);
    const saved = applyMode(old, devices, 'balanced');
    assert.deepEqual(readCurves(saved).balanced.pump, expected);
});

test('el modo se lee de la configuración sin preguntar los dispositivos', () => {
    for (const mode of MODES)
        assert.equal(configuredMode(applyMode(base(), devices, mode)), mode);
    assert.equal(configuredMode(base()), null);
    const mixed = applyMode(base(), devices, 'silent');
    mixed.fans.speeds[1].speeds = [120, 120, 120, 120];
    assert.equal(configuredMode(mixed), null);
});

test('modo por defecto: curvas casi planas como antes de instalar, con sus mínimos', () => {
    assert.ok(MODES.includes('default'));
    const config = applyMode(applyMode(base(), devices, 'performance'), devices, 'default');
    assert.deepEqual(readCurves(config).default, DEFAULTS.default);
    const speeds = Object.fromEntries(config.fans.speeds.map(g => [g.device_id, g.speeds]));
    assert.deepEqual(speeds['wireless:a'], Array(4).fill(curveName('default', 'packs')));
    assert.equal(config.aio['hid:aio'].pump_speed, curveName('default', 'pump'));
    assert.equal(activeMode(config, devices), 'default');
    assert.equal(configuredMode(config), 'default');
    assert.equal(activeMode(applyMode(config, devices, 'silent'), devices), 'silent');
});

test('una configuración sin curvas del modo por defecto lo aplica con las de serie', () => {
    const old = applyMode(base(), devices, 'balanced');
    old.fan_curves = old.fan_curves.filter(c => !c.name.startsWith('panel-default-'));
    const next = applyMode(old, devices, 'default');
    assert.deepEqual(readCurves(next).default, DEFAULTS.default);
    assert.equal(next.fan_curves.length, MODES.length * ROLES.length);
});

test('las curvas de serie por defecto reproducen lo medido con el PC en marcha', () => {
    // 59 % ≈ 1200 RPM en los packs, 65 % ≈ 1620 en el ventilador de la líquida,
    // 95 % ≈ 3460 en la bomba.
    const flat = role => DEFAULTS.default[role].slice(0, 2).map(([, duty]) => duty);
    assert.deepEqual(ROLES.map(flat), [[59, 59], [65, 65], [95, 95]]);
});
