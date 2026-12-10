// Textos del menú a partir de lo que devuelve el daemon.
import {findTargets} from './modes.js';

const degrees = v => Number.isFinite(v) ? `${Math.round(v)} °C` : '—';

export function summarize(devices, telemetry, sensors) {
    const {packs, aio} = findTargets(devices);
    const sensor = match => sensors.find(s => match(s.source))?.current_value;
    const rpm = (label, values) =>
        ({label, value: values.length ? `${values.join(' · ')} RPM` : '—'});

    const fans = packs.map((id, i) => {
        const count = devices.find(d => d.device_id === id).fan_count;
        return rpm(`Pack ${i + 1}`, (telemetry.fan_rpms?.[id] ?? []).slice(0, count));
    });
    if (aio) {
        const pump = telemetry.pump_rpms?.[aio];
        fans.push(rpm('Ventilador líquida', (telemetry.fan_rpms?.[aio] ?? []).slice(0, 1)),
            rpm('Bomba', pump === undefined ? [] : [pump]));
    }

    return {
        cpu: degrees(sensor(s => s.type === 'hwmon' && s.name === 'k10temp' && s.label === 'temp1')),
        gpu: degrees(sensor(s => s.type === 'nvidia_gpu' && s.metric === 'temp')),
        liquid: degrees(telemetry.coolant_temps?.[aio]),
        fans,
    };
}
