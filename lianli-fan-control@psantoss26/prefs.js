import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {CurveEditor} from './lib/editor.js';
import {daemon} from './lib/gio.js';
import {MODES, ROLES, DEFAULTS, readCurves, writeCurves} from './lib/modes.js';

const MODE_PAGES = {
    silent: ['Silencioso', 'audio-volume-muted-symbolic'],
    balanced: ['Equilibrado', 'power-profile-balanced-symbolic'],
    performance: ['Rendimiento', 'power-profile-performance-symbolic'],
    default: ['Por defecto', 'emblem-system-symbolic'],
};
const ROLE_GROUPS = {
    packs: ['Packs de ventiladores', 'Siguen la mayor temperatura entre CPU y GPU', [20, 95]],
    aioFan: ['Ventilador de la líquida', 'Sigue la temperatura del líquido', [20, 55]],
    pump: ['Bomba', 'Sigue la temperatura del líquido. Mínimo 60 %', [20, 55]],
};

export default class LianLiFanControlPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        window.set_default_size(720, 880);
        const editors = {};
        const saveButtons = [];

        const toast = title => window.add_toast(new Adw.Toast({title, timeout: 4}));

        const save = async () => {
            saveButtons.forEach(b => (b.sensitive = false));
            try {
                const curves = Object.fromEntries(MODES.map(mode => [mode,
                    Object.fromEntries(ROLES.map(role => [role, editors[mode][role].points]))]));
                const devices = await daemon.call('ListDevices');
                const config = await daemon.call('GetConfig');
                await daemon.setConfig(writeCurves(config, devices, curves));
                toast('Curvas guardadas');
            } catch (e) {
                toast(`No se han guardado: ${e.message}`);
            } finally {
                saveButtons.forEach(b => (b.sensitive = true));
            }
        };

        for (const mode of MODES) {
            const [title, icon] = MODE_PAGES[mode];
            const page = new Adw.PreferencesPage({title, icon_name: icon});
            window.add(page);
            editors[mode] = {};

            for (const role of ROLES) {
                const [name, description, range] = ROLE_GROUPS[role];
                const group = new Adw.PreferencesGroup({title: name, description});
                const editor = new CurveEditor(role, range);
                const frame = new Gtk.Frame({child: editor, css_classes: ['card']});
                group.add(frame);
                page.add(group);
                editors[mode][role] = editor;
            }

            const buttons = new Gtk.Box({spacing: 12, halign: Gtk.Align.END});
            const reset = new Gtk.Button({label: 'Valores de serie'});
            reset.connect('clicked', () => {
                for (const role of ROLES)
                    editors[mode][role].points = DEFAULTS[mode][role];
            });
            // Sin las curvas actuales cargadas no se puede guardar encima.
            const apply = new Gtk.Button({
                label: 'Guardar', css_classes: ['suggested-action'], sensitive: false,
            });
            apply.connect('clicked', save);
            saveButtons.push(apply);
            buttons.append(reset);
            buttons.append(apply);
            const group = new Adw.PreferencesGroup();
            group.add(buttons);
            page.add(group);
        }

        daemon.call('GetConfig').then(config => {
            const curves = readCurves(config);
            for (const mode of MODES) {
                for (const role of ROLES)
                    editors[mode][role].points = curves[mode][role];
            }
            saveButtons.forEach(b => (b.sensitive = true));
        }).catch(e => toast(e.message));
    }
}
