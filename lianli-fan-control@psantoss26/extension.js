import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {daemon} from './lib/gio.js';
import {MODES, applyMode, activeMode, configuredMode} from './lib/modes.js';
import {summarize} from './lib/status.js';

const MODE_LABELS = {
    silent: 'Silencioso', balanced: 'Equilibrado', performance: 'Rendimiento',
    default: 'Por defecto',
};
const REFRESH_SECONDS = 2;

const Indicator = GObject.registerClass(
class Indicator extends PanelMenu.Button {
    _init(extension) {
        super._init(0.0, extension.metadata.name);
        this._timer = 0;
        this._alive = true;
        this._busy = false;
        this.connect('destroy', () => {
            this._alive = false;
            this._stop();
            this._monitor?.cancel();
        });

        const icon = name => Gio.icon_new_for_string(`${extension.path}/icons/${name}-symbolic.svg`);
        const box = new St.BoxLayout({style_class: 'panel-status-indicators-box'});
        box.add_child(new St.Icon({
            gicon: icon('fan'),
            style_class: 'system-status-icon',
            style: 'margin-right: 0; padding-right: 0;',
        }));
        // Barras de nivel: 1, 2 o 3 encendidas, las tres en gris en «Por defecto» y
        // ocultas si la configuración no es un modo.
        const LEVELS = {silent: 1, balanced: 2, performance: 3, default: 0};
        this._levels = new Map(MODES.map(mode => [mode, icon(`level-${LEVELS[mode]}`)]));
        this._level = new St.Icon({
            style_class: 'system-status-icon',
            style: 'margin-left: 0; padding-left: 0;',
            visible: false,
        });
        box.add_child(this._level);
        this.add_child(box);

        this._temps = new PopupMenu.PopupMenuSection();
        this._fans = new PopupMenu.PopupMenuSection();
        this._rows = new Map();
        this.menu.addMenuItem(this._temps);
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem('Velocidad'));
        this.menu.addMenuItem(this._fans);
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem('Modo'));

        this._modes = new Map(MODES.map(mode => {
            const item = new PopupMenu.PopupMenuItem(MODE_LABELS[mode]);
            item.connect('activate', () => this._setMode(mode));
            this.menu.addMenuItem(item);
            return [mode, item];
        }));

        this._error = new PopupMenu.PopupMenuItem('', {reactive: false});
        this._error.label.clutter_text.line_wrap = true;
        this._error.visible = false;
        this.menu.addMenuItem(this._error);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addAction('Editar curvas…', () => extension.openPreferences());

        // Con el menú cerrado, el modo sale del archivo del daemon, solo cuando cambia.
        this._config = Gio.File.new_for_path(
            `${GLib.get_user_config_dir()}/lianli/config.json`);
        this._monitor = this._config.monitor_file(Gio.FileMonitorFlags.WATCH_MOVES, null);
        this._monitor.connect('changed', () => this._readMode());
        this._readMode();

        // Solo se consulta al daemon mientras el menú está abierto.
        this.menu.connect('open-state-changed', (_menu, open) => {
            this._stop();
            if (!open)
                return;
            this._refresh();
            this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, REFRESH_SECONDS, () => {
                this._refresh();
                return GLib.SOURCE_CONTINUE;
            });
        });
    }

    _stop() {
        if (this._timer)
            GLib.Source.remove(this._timer);
        this._timer = 0;
    }

    _readMode() {
        this._config.load_contents_async(null, (file, result) => {
            try {
                const [, bytes] = file.load_contents_finish(result);
                const config = JSON.parse(new TextDecoder().decode(bytes));
                if (this._alive)
                    this._showMode(configuredMode(config));
            } catch (e) {
                // A medio escribir o sin archivo: se queda lo que había.
                console.debug(`[lianli-fan-control] ${e.message}`);
            }
        });
    }

    _row(section, label, value) {
        let row = this._rows.get(label);
        if (!row) {
            const item = new PopupMenu.PopupMenuItem(label, {reactive: false});
            row = new St.Label({x_expand: true, x_align: Clutter.ActorAlign.END});
            item.add_child(row);
            section.addMenuItem(item);
            this._rows.set(label, row);
        }
        row.text = value;
    }

    async _refresh() {
        if (this._reading)
            return;
        this._reading = true;
        try {
            const [devices, telemetry, sensors, config] = await Promise.all(
                ['ListDevices', 'GetTelemetry', 'ListSensors', 'GetConfig']
                    .map(method => daemon.call(method)));
            if (!this._alive)
                return;
            const status = summarize(devices, telemetry, sensors);
            this._row(this._temps, 'CPU', status.cpu);
            this._row(this._temps, 'GPU', status.gpu);
            this._row(this._temps, 'Líquido', status.liquid);
            if (this._fanCount !== status.fans.length) {
                this._fans.removeAll();
                for (const label of this._rows.keys()) {
                    if (!['CPU', 'GPU', 'Líquido'].includes(label))
                        this._rows.delete(label);
                }
                this._fanCount = status.fans.length;
            }
            for (const {label, value} of status.fans)
                this._row(this._fans, label, value);
            this._showMode(activeMode(config, devices));
            if (!this._failedWrite)
                this._error.visible = false;
        } catch (e) {
            this._showError(e);
        } finally {
            this._reading = false;
        }
    }

    async _setMode(mode) {
        if (this._busy)
            return;
        this._busy = true;
        this._failedWrite = false;
        try {
            const devices = await daemon.call('ListDevices');
            const config = await daemon.call('GetConfig');
            await daemon.setConfig(applyMode(config, devices, mode));
            if (this._alive)
                this._showMode(mode);
        } catch (e) {
            this._failedWrite = true;
            this._showError(e);
            if (this._alive)
                Main.notifyError('Ventiladores: no se ha cambiado el modo', e.message);
        } finally {
            this._busy = false;
        }
    }

    _showMode(active) {
        this._level.visible = Boolean(active);
        if (active)
            this._level.gicon = this._levels.get(active);
        for (const [mode, item] of this._modes) {
            item.setOrnament(mode === active
                ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE);
        }
    }

    _showError(error) {
        if (!this._alive)
            return;
        console.warn(`[lianli-fan-control] ${error.message}`);
        this._error.label.text = error.message;
        this._error.visible = true;
    }
});

export default class LianLiFanControlExtension extends Extension {
    enable() {
        this._indicator = new Indicator(this);
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
