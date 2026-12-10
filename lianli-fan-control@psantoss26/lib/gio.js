// Transporte del protocolo sobre el socket del daemon, sin bloquear el hilo principal.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {createClient} from './client.js';

Gio._promisify(Gio.SocketClient.prototype, 'connect_async');
Gio._promisify(Gio.OutputStream.prototype, 'write_bytes_async');
Gio._promisify(Gio.DataInputStream.prototype, 'read_line_async');

async function send(line) {
    const path = GLib.build_filenamev([GLib.get_user_runtime_dir(), 'lianli-daemon.sock']);
    const socket = new Gio.SocketClient({timeout: 10});
    const connection = await socket.connect_async(new Gio.UnixSocketAddress({path}), null)
        .catch(() => {
            throw new Error('El servicio lianli-daemon no responde');
        });
    try {
        await connection.get_output_stream().write_bytes_async(
            new GLib.Bytes(new TextEncoder().encode(line)), GLib.PRIORITY_DEFAULT, null);
        const input = new Gio.DataInputStream({base_stream: connection.get_input_stream()});
        const [reply] = await input.read_line_async(GLib.PRIORITY_DEFAULT, null);
        // Según quién haya promisificado antes el método, llega texto o bytes.
        return typeof reply === 'string' ? reply : new TextDecoder().decode(reply ?? new Uint8Array());
    } finally {
        connection.close(null);
    }
}

export const daemon = createClient(send);
