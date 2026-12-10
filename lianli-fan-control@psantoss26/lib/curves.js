// Curvas como listas de [°C, %]. La interpolación entre puntos la hace el daemon.

export const MIN_DUTY = Object.freeze({packs: 30, aioFan: 30, pump: 60});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Ordena, limita y obliga a que la velocidad nunca baje al subir la temperatura.
export function sanitizeCurve(role, points) {
    const valid = Array.isArray(points) && points.length >= 2 &&
        points.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
    if (!valid)
        throw new Error(`Curva no válida (${role})`);

    let floor = MIN_DUTY[role];
    return [...points].sort((a, b) => a[0] - b[0]).map(([temp, duty]) => {
        floor = clamp(Math.round(duty), floor, 100);
        return [clamp(Math.round(temp), 0, 100), floor];
    });
}

// Mueve un punto sin cruzar a sus vecinos. Devuelve una curva nueva.
export function movePoint(role, points, index, temp, duty) {
    const prev = points[index - 1];
    const next = points[index + 1];
    const moved = [
        clamp(Math.round(temp), prev ? prev[0] + 1 : 0, next ? next[0] - 1 : 100),
        clamp(Math.round(duty), prev ? prev[1] : MIN_DUTY[role], next ? next[1] : 100),
    ];
    return points.map((p, i) => i === index ? moved : [...p]);
}
