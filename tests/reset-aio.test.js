import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chmodSync, mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';

const script = new URL('../reset-aio.py', import.meta.url).pathname;

// Descriptor HID de la interfaz: el último par de bytes es la longitud que anuncia.
const hid = length => Buffer.from([0x09, 0x21, 0x10, 0x01, 0x00, 0x01, 0x22, length, 0x00]);

function sysfs(devices) {
    const root = mkdtempSync(join(tmpdir(), 'sysfs-'));
    for (const [name, vendor, product, length] of devices) {
        const dir = join(root, name);
        mkdirSync(dir);
        writeFileSync(join(dir, 'idVendor'), `${vendor}\n`);
        writeFileSync(join(dir, 'idProduct'), `${product}\n`);
        writeFileSync(join(dir, 'busnum'), '1\n');
        writeFileSync(join(dir, 'devnum'), '11\n');
        writeFileSync(join(dir, 'descriptors'), hid(length));
    }
    return root;
}

const check = root => execFileSync('python3', ['-I', script, '--check', root]).toString().trim();

test('marca para reiniciar la líquida que anuncia el descriptor cortado', () => {
    assert.equal(check(sysfs([['1-8.1', '0416', '7395', 59]])), '/dev/bus/usb/001/011');
});

test('no toca la líquida con el descriptor completo', () => {
    assert.equal(check(sysfs([['1-8.1', '0416', '7395', 62]])), '');
});

test('no toca otros dispositivos con la misma longitud', () => {
    assert.equal(check(sysfs([['1-2', '373b', '101a', 59]])), '');
});

// Al iniciar sesión, el permiso sobre el USB llega unas décimas después de arrancar el servicio.
const abrir = `
import os, runpy, sys, threading
abrir = runpy.run_path(sys.argv[1])["abrir"]
if sys.argv[3] == "llega":
    threading.Timer(0.3, os.chmod, (sys.argv[2], 0o600)).start()
os.close(abrir(sys.argv[2], plazo=2))
`;

function sinPermiso(llega) {
    const nodo = join(mkdtempSync(join(tmpdir(), 'usb-')), '010');
    writeFileSync(nodo, '');
    chmodSync(nodo, 0o000);
    return () => execFileSync('python3', ['-I', '-c', abrir, script, nodo, llega], {stdio: 'pipe'});
}

test('espera a que llegue el permiso sobre el USB', () => {
    sinPermiso('llega')();
});

test('desiste si el permiso no llega en el plazo', () => {
    assert.throws(sinPermiso('nunca'), /PermissionError/);
});
