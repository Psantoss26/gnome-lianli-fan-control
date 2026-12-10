// Gráfica de una curva con puntos arrastrables.
import Adw from 'gi://Adw';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

import {MIN_DUTY, movePoint} from './curves.js';

const MARGIN = {left: 44, right: 14, top: 12, bottom: 28};
const GRAB_RADIUS = 20;

export const CurveEditor = GObject.registerClass(
class CurveEditor extends Gtk.DrawingArea {
    _init(role, range) {
        super._init({height_request: 170, hexpand: true});
        this._role = role;
        this._range = range;
        this._points = [];
        this._dragging = -1;
        this._readout = '';
        this.set_draw_func((_area, cr, width, height) => this._draw(cr, width, height));

        const drag = new Gtk.GestureDrag();
        drag.connect('drag-begin', (_g, x, y) => {
            this._start = [x, y];
            this._dragging = this._nearest(x, y);
            this._showReadout();
        });
        drag.connect('drag-update', (_g, dx, dy) => {
            if (this._dragging < 0)
                return;
            const [temp, duty] = this._toValues(this._start[0] + dx, this._start[1] + dy);
            this._points = movePoint(this._role, this._points, this._dragging, temp, duty);
            this._showReadout();
        });
        drag.connect('drag-end', () => {
            this._dragging = -1;
        });
        this.add_controller(drag);
    }

    get points() {
        return this._points;
    }

    set points(points) {
        this._points = points.map(p => [...p]);
        this._readout = '';
        this.queue_draw();
    }

    // El eje se amplía si la curva guardada se sale del rango habitual.
    _axis() {
        const temps = this._points.map(p => p[0]);
        return [Math.min(this._range[0], ...temps), Math.max(this._range[1], ...temps)];
    }

    _plot() {
        return [this.get_width() - MARGIN.left - MARGIN.right,
            this.get_height() - MARGIN.top - MARGIN.bottom];
    }

    _toPixels(temp, duty) {
        const [lo, hi] = this._axis();
        const [w, h] = this._plot();
        return [MARGIN.left + (temp - lo) / (hi - lo) * w, MARGIN.top + (1 - duty / 100) * h];
    }

    _toValues(x, y) {
        const [lo, hi] = this._axis();
        const [w, h] = this._plot();
        const temp = lo + (x - MARGIN.left) / w * (hi - lo);
        return [Math.min(hi, Math.max(lo, temp)), (1 - (y - MARGIN.top) / h) * 100];
    }

    _nearest(x, y) {
        let best = -1;
        let distance = GRAB_RADIUS;
        this._points.forEach((point, i) => {
            const [px, py] = this._toPixels(...point);
            const d = Math.hypot(px - x, py - y);
            if (d < distance)
                [best, distance] = [i, d];
        });
        return best;
    }

    _showReadout() {
        const point = this._points[this._dragging];
        this._readout = point ? `${point[0]} °C → ${point[1]} %` : '';
        this.queue_draw();
    }

    _draw(cr, width, height) {
        const fg = this.get_color();
        const accent = Adw.StyleManager.get_default().get_accent_color_rgba();
        const color = (c, alpha) => cr.setSourceRGBA(c.red, c.green, c.blue, alpha);
        const line = (a, b) => {
            cr.moveTo(...a);
            cr.lineTo(...b);
            cr.stroke();
        };
        const text = (value, x, y) => {
            cr.moveTo(x, y);
            cr.showText(value);
        };
        const [lo, hi] = this._axis();
        const bottom = height - MARGIN.bottom;
        const right = width - MARGIN.right;

        cr.setFontSize(11);
        cr.setLineWidth(1);
        for (let duty = 0; duty <= 100; duty += 20) {
            const [, y] = this._toPixels(lo, duty);
            color(fg, 0.12);
            line([MARGIN.left, y], [right, y]);
            color(fg, 0.6);
            text(`${duty} %`, 6, y + 4);
        }
        for (let temp = Math.ceil(lo / 10) * 10; temp <= hi; temp += 10) {
            const [x] = this._toPixels(temp, 0);
            color(fg, 0.12);
            line([x, MARGIN.top], [x, bottom]);
            color(fg, 0.6);
            text(`${temp}°`, x - 8, height - 10);
        }

        // Zona prohibida bajo el mínimo.
        const [, minY] = this._toPixels(lo, MIN_DUTY[this._role]);
        color(fg, 0.07);
        cr.rectangle(MARGIN.left, minY, right - MARGIN.left, bottom - minY);
        cr.fill();

        if (this._points.length) {
            const pixels = this._points.map(p => this._toPixels(...p));
            color(accent, 1);
            cr.setLineWidth(2);
            cr.moveTo(MARGIN.left, pixels[0][1]);
            for (const p of pixels)
                cr.lineTo(...p);
            cr.lineTo(right, pixels.at(-1)[1]);
            cr.stroke();
            for (const [x, y] of pixels) {
                cr.arc(x, y, 6, 0, 2 * Math.PI);
                cr.fill();
            }
        }

        color(fg, 0.9);
        text(this._readout, MARGIN.left + 8, MARGIN.top + 12);
        cr.$dispose();
    }
});
