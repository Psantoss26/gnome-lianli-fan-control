# gnome-lianli-fan-control

Extensión de GNOME Shell 50 para controlar los ventiladores Lian Li desde la barra superior.
Usa el servicio `lianli-daemon`, que es quien mueve el hardware.

## Qué hace

- Junto al icono, tres barras que indican el modo activo (1 Silencioso, 2 Equilibrado, 3 Rendimiento, las tres en gris Por defecto), al día aunque el menú esté cerrado.
- Menú con las temperaturas de CPU, GPU y líquido, y las RPM de cada pack, del ventilador de la líquida y de la bomba.
- Cuatro modos: Silencioso, Equilibrado, Rendimiento y Por defecto.
  Por defecto imita cómo iban en Ubuntu antes de instalar nada (packs ~1560 RPM, bomba ~3000), y sube al 100 % si se calientan.
- Editor de curvas (Ajustes de la extensión): arrastra los puntos y pulsa «Guardar».

Los packs siguen la mayor temperatura entre CPU y GPU; la líquida y la bomba, la del líquido.

El porcentaje de la bomba es sobre su rango de giro (800–3600 RPM), no sobre cero: 60 % son unas 2480 RPM.

## Requisitos

- `lianli-daemon` instalado como servicio de usuario.
- `nvidia-smi` (la curva de los packs lee la GPU con él).
- CPU AMD (sensor `k10temp`).

## Instalar

```bash
./install.sh
```

Enlaza la extensión desde este repositorio, activa `lianli-daemon` al inicio y habilita la extensión.
En Wayland hay que cerrar sesión una vez para que aparezca el icono.

Instalar no cambia ninguna curva: eso ocurre al elegir un modo o al guardar en el editor.

También añade un paso previo a `lianli-daemon` (`reset-aio.py`). La Galahad II Vision (`0416:7395`)
arranca a veces anunciando un descriptor USB cortado y el daemon no la encuentra; el paso la
reinicia por USB solo en ese caso. Si mueves el repositorio, vuelve a ejecutar `./install.sh`.

## Desinstalar

```bash
gnome-extensions disable lianli-fan-control@psantoss26
rm ~/.local/share/gnome-shell/extensions/lianli-fan-control@psantoss26
rm ~/.config/systemd/user/lianli-daemon.service.d/reset-aio.conf
```

El daemon sigue aplicando el último modo elegido.

## Seguridad

- La bomba nunca baja del 60 % y los ventiladores nunca del mínimo marcado en el editor.
- Si falla la lectura de CPU o GPU, el comando de temperatura falla y el daemon pone los packs al 100 %.

## Pruebas

```bash
npm test
```

## Documentación

[Estado](.docs/ESTADO.md) · [Decisiones](.docs/DECISIONES.md) · [Protocolo del daemon](.docs/PROTOCOLO.md)
