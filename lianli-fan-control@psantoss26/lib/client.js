// Protocolo del daemon: una línea JSON de ida y otra de vuelta. `transport` la lleva.
// Toda escritura pasa por setConfig: sanea las curvas y la envuelve en Guarded.
import {sanitizeCurve} from './curves.js';
import {roleOfCurve} from './modes.js';

function parseReply(raw) {
    let reply = null;
    try {
        reply = JSON.parse(raw);
    } catch {
        // se trata abajo
    }
    if (reply?.status === 'error')
        throw new Error(reply.message);
    if (reply?.status !== 'ok')
        throw new Error('Respuesta no válida del daemon');
    return reply.data;
}

export function createClient(transport) {
    const call = async (method, params) =>
        parseReply(await transport(`${JSON.stringify({method, params})}\n`));

    return {
        call,
        async setConfig(config) {
            const safe = {
                ...config,
                fan_curves: (config.fan_curves ?? []).map(c => {
                    const role = roleOfCurve(c.name);
                    return role ? {...c, curve: sanitizeCurve(role, c.curve)} : c;
                }),
            };
            const info = await call('GetDaemonInfo');
            return call('Guarded', {
                guard: {
                    client_version: info.version,
                    protocol_version: info.protocol_version,
                    instance_id: info.instance_id,
                },
                request: {method: 'SetConfig', params: {config: safe}},
            });
        },
    };
}
