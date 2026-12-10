import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from '../lianli-fan-control@psantoss26/lib/status.js';

const devices = [
    {device_id: 'p1', has_fan: true, has_pump: false, fan_count: 2},
    {device_id: 'aio', has_fan: true, has_pump: true, fan_count: 1},
    {device_id: 'p2', has_fan: true, has_pump: false, fan_count: 1},
];
const telemetry = {
    coolant_temps: {aio: 33.4},
    fan_rpms: {p1: [1571, 1574, 0, 0], p2: [1566], aio: [1620, 2970]},
    pump_rpms: {aio: 2970},
};
const sensors = [
    {source: {type: 'hwmon', name: 'k10temp', label: 'temp3'}, current_value: 38},
    {source: {type: 'hwmon', name: 'k10temp', label: 'temp1'}, current_value: 60.5},
    {source: {type: 'nvidia_gpu', metric: 'usage'}, current_value: 5},
    {source: {type: 'nvidia_gpu', metric: 'temp'}, current_value: 42},
];

test('temperaturas y RPM que muestra el menú', () => {
    assert.deepEqual(summarize(devices, telemetry, sensors), {
        cpu: '61 °C', gpu: '42 °C', liquid: '33 °C',
        fans: [
            {label: 'Pack 1', value: '1571 · 1574 RPM'},
            {label: 'Pack 2', value: '1566 RPM'},
            {label: 'Ventilador líquida', value: '1620 RPM'},
            {label: 'Bomba', value: '2970 RPM'},
        ],
    });
});

test('lo que no llega se muestra como guion', () => {
    const empty = summarize(devices.slice(0, 1), {}, []);
    assert.deepEqual(empty, {cpu: '—', gpu: '—', liquid: '—',
        fans: [{label: 'Pack 1', value: '—'}]});
});
