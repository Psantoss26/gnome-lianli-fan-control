import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '../lianli-fan-control@psantoss26/lib/client.js';
import {curveName} from '../lianli-fan-control@psantoss26/lib/modes.js';

const info = {version: '1.3.5', protocol_version: 1, instance_id: 'abc'};

function fakeDaemon(replies) {
    const sent = [];
    const client = createClient(async line => {
        assert.ok(line.endsWith('\n'));
        const msg = JSON.parse(line);
        sent.push(msg);
        return replies[msg.method] ?? JSON.stringify({status: 'ok', data: null});
    });
    return {client, sent};
}
const ok = data => JSON.stringify({status: 'ok', data});

test('las escrituras van envueltas en Guarded con los datos del daemon', async () => {
    const {client, sent} = fakeDaemon({GetDaemonInfo: ok(info)});
    await client.setConfig({fan_curves: []});
    assert.deepEqual(sent.map(m => m.method), ['GetDaemonInfo', 'Guarded']);
    assert.deepEqual(sent[1].params.guard,
        {client_version: '1.3.5', protocol_version: 1, instance_id: 'abc'});
    assert.deepEqual(sent[1].params.request,
        {method: 'SetConfig', params: {config: {fan_curves: []}}});
});

test('un valor bajo el mínimo se sube antes de enviarse', async () => {
    const {client, sent} = fakeDaemon({GetDaemonInfo: ok(info)});
    await client.setConfig({fan_curves: [
        {name: curveName('silent', 'pump'), curve: [[30, 0], [40, 10]]},
        {name: curveName('silent', 'packs'), curve: [[30, 0], [40, 90]]},
    ]});
    const curves = sent[1].params.request.params.config.fan_curves;
    assert.deepEqual(curves.map(c => c.curve), [[[30, 60], [40, 60]], [[30, 30], [40, 90]]]);
});

test('una curva inservible no llega a enviarse', async () => {
    const {client, sent} = fakeDaemon({GetDaemonInfo: ok(info)});
    await assert.rejects(client.setConfig(
        {fan_curves: [{name: curveName('silent', 'pump'), curve: []}]}));
    assert.equal(sent.length, 0);
});

test('devuelve los datos de las lecturas', async () => {
    const {client} = fakeDaemon({ListDevices: ok([{device_id: 'x'}])});
    assert.deepEqual(await client.call('ListDevices'), [{device_id: 'x'}]);
});

test('errores del daemon y respuestas rotas se rechazan', async () => {
    const error = fakeDaemon({GetConfig: JSON.stringify({status: 'error', message: 'no puedo'})});
    await assert.rejects(error.client.call('GetConfig'), /no puedo/);
    for (const raw of ['', 'basura', '{"data":1}', 'null']) {
        const broken = fakeDaemon({GetConfig: raw});
        await assert.rejects(broken.client.call('GetConfig'), /respuesta/i);
    }
});
