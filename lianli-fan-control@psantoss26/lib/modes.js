// Modos y su traducción a la configuración del daemon. El daemon es el único
// almacén: guarda las 12 curvas y el modo activo es el que referencian los grupos.
import {sanitizeCurve} from './curves.js';

export const MODES = ['silent', 'balanced', 'performance', 'default'];
export const ROLES = ['packs', 'aioFan', 'pump'];

export const DEFAULTS = {
    silent: {
        packs: [[40, 30], [55, 35], [70, 50], [80, 75], [88, 100]],
        aioFan: [[40, 30], [51, 35], [63, 55], [74, 80], [85, 100]],
        pump: [[40, 60], [58, 70], [74, 85], [85, 100]],
    },
    balanced: {
        packs: [[40, 35], [55, 45], [65, 60], [75, 80], [85, 100]],
        aioFan: [[40, 35], [51, 50], [63, 70], [74, 100]],
        pump: [[40, 70], [54, 80], [67, 100]],
    },
    performance: {
        packs: [[40, 50], [55, 65], [65, 80], [72, 100]],
        aioFan: [[36, 50], [49, 70], [63, 100]],
        pump: [[40, 85], [54, 100]],
    },
    // Imita lo medido el 11-12-2026 con el PC en marcha: packs ~1200 RPM, ventilador
    // de la líquida ~1620, bomba ~3460. Casi planas, pero suben al 100 % si se calienta.
    default: {
        packs: [[40, 59], [80, 59], [88, 100]],
        aioFan: [[40, 65], [74, 65], [85, 100]],
        pump: [[40, 95], [74, 95], [85, 100]],
    },
};

const PREFIX = 'panel';

export const curveName = (mode, role) => `${PREFIX}-${mode}-${role}`;

// Rol de una curva nuestra, o null si es de otro.
export function roleOfCurve(name) {
    for (const mode of MODES) {
        const role = ROLES.find(r => curveName(mode, r) === name);
        if (role)
            return role;
    }
    return null;
}

export function findTargets(devices) {
    return {
        packs: devices.filter(d => d.has_fan && !d.has_pump).map(d => d.device_id),
        aio: devices.find(d => d.has_pump)?.device_id ?? null,
    };
}

// Temperatura de la CPU en °C. Si falta la lectura el comando falla,
// y el daemon responde a un sensor fallido poniendo los ventiladores al 100 %.
export function cpuTempCommand(hwmon = '/sys/class/hwmon') {
    return 'set -e; c=; ' +
        `for d in ${hwmon}/hwmon*; do ` +
        'if [ "$(cat $d/name)" = k10temp ]; then c=$(cat $d/temp1_input); fi; done; ' +
        'case "$c" in \'\'|*[!0-9]*) exit 1;; esac; echo $((c / 1000))';
}

// Versiones anteriores guardaban la líquida y la bomba en grados de líquido:
// 30–50 °C de líquido equivalen aquí a 40–85 °C de CPU.
const liquidToCpu = points => points.map(([temp, duty]) => [40 + (temp - 30) * 2.25, duty]);

export function readCurves(config) {
    const stored = new Map((config.fan_curves ?? []).map(c => [c.name, c]));
    // Una curva rota (editada por fuera) no debe bloquear los modos ni «Guardar».
    const read = (mode, role) => {
        try {
            const {curve, temp_source: source} = stored.get(curveName(mode, role));
            return sanitizeCurve(role,
                source?.type === 'wireless_coolant' ? liquidToCpu(curve) : curve);
        } catch {
            return sanitizeCurve(role, DEFAULTS[mode][role]);
        }
    };
    return Object.fromEntries(MODES.map(mode =>
        [mode, Object.fromEntries(ROLES.map(role => [role, read(mode, role)]))]));
}

function requireTargets(devices) {
    const targets = findTargets(devices);
    if (!targets.aio)
        throw new Error('No se encuentra la refrigeración líquida');
    if (!targets.packs.length)
        throw new Error('No se encuentran los packs de ventiladores');
    return targets;
}

export function writeCurves(config, devices, curves) {
    requireTargets(devices);
    const command = cpuTempCommand();
    const ours = MODES.flatMap(mode => ROLES.map(role => ({
        name: curveName(mode, role),
        temp_source: {type: 'command', cmd: command},
        temp_command: command,
        curve: sanitizeCurve(role, curves[mode][role]),
    })));
    const others = (config.fan_curves ?? []).filter(c => !roleOfCurve(c.name));
    return {...config, fan_curves: [...others, ...ours]};
}

// La líquida va en `aio` y los packs en `fans`: si la líquida estuviera en `fans`,
// el daemon la movería a `aio` al arrancar y quedarían dos órdenes a la vez.
export function applyMode(config, devices, mode) {
    const {packs, aio} = requireTargets(devices);
    const name = role => curveName(mode, role);
    const ours = packs.map(id => ({device_id: id, speeds: Array(4).fill(name('packs'))}));
    const ids = new Set([...packs, aio]);
    const others = (config.fans?.speeds ?? []).filter(g => !ids.has(g.device_id));
    const next = writeCurves(config, devices, readCurves(config));
    return {
        ...next,
        fans: {...config.fans, speeds: [...others, ...ours]},
        aio: {...config.aio, [aio]: {
            ...config.aio?.[aio],
            pump_speed: name('pump'),
            fan_speeds: [name('aioFan'), 0, 0, 0],
        }},
    };
}

export function activeMode(config, devices) {
    const {packs, aio} = findTargets(devices);
    const groups = new Map((config.fans?.speeds ?? []).map(g => [g.device_id, g.speeds]));
    const liquid = config.aio?.[aio];
    return MODES.find(mode =>
        packs.length &&
        packs.every(id => groups.get(id)?.[0] === curveName(mode, 'packs')) &&
        liquid?.fan_speeds?.[0] === curveName(mode, 'aioFan') &&
        liquid?.pump_speed === curveName(mode, 'pump')
    ) ?? null;
}

// El modo según solo la configuración (el archivo del daemon), sin pedirle nada:
// sus grupos de `fans` se toman como los packs y los de `aio`, como la líquida.
export function configuredMode(config) {
    return activeMode(config, [
        ...(config.fans?.speeds ?? []).map(g => ({device_id: g.device_id, has_fan: true})),
        ...Object.keys(config.aio ?? {}).map(id => ({device_id: id, has_pump: true})),
    ]);
}
