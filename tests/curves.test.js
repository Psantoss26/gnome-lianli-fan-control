import test from 'node:test';
import assert from 'node:assert/strict';
import {MIN_DUTY, sanitizeCurve, movePoint} from '../lianli-fan-control@psantoss26/lib/curves.js';

test('mínimos: ventiladores 30 %, bomba 60 %', () => {
    assert.deepEqual(MIN_DUTY, {packs: 30, aioFan: 30, pump: 60});
});

test('la bomba al 10 % sube a 60 %; justo en el mínimo no cambia', () => {
    assert.deepEqual(sanitizeCurve('pump', [[30, 10], [40, 60], [50, 130]]),
        [[30, 60], [40, 60], [50, 100]]);
    assert.deepEqual(sanitizeCurve('packs', [[30, 29], [40, 30]]), [[30, 30], [40, 30]]);
});

test('ordena por temperatura y nunca baja al subir la temperatura', () => {
    assert.deepEqual(sanitizeCurve('aioFan', [[50, 40], [30, 70], [150, 80]]),
        [[30, 70], [50, 70], [100, 80]]);
});

test('rechaza curvas que no son una lista de al menos dos números', () => {
    for (const bad of [null, [], [[30, 40]], [[30, 'x'], [40, 50]], [[30, NaN], [40, 50]]])
        assert.throws(() => sanitizeCurve('pump', bad), /curva/i);
});

test('arrastrar un punto no cruza a los vecinos ni baja del mínimo', () => {
    const c = [[30, 60], [40, 70], [50, 90]];
    assert.deepEqual(movePoint('pump', c, 1, 80, 20), [[30, 60], [49, 60], [50, 90]]);
    assert.deepEqual(movePoint('pump', c, 1, 10, 100), [[30, 60], [31, 90], [50, 90]]);
    assert.deepEqual(c, [[30, 60], [40, 70], [50, 90]]);
});
