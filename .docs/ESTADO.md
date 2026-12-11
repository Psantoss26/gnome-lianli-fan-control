# Estado

A 10-12-2026: instalada y en uso (GNOME Shell 50.1, `lianli-daemon` 1.3.5 activado al inicio).

## Comprobado en el equipo

Con el código de la extensión contra el daemon real, y dejando la configuración como estaba:

| Prueba | Resultado |
|---|---|
| Silencioso → Equilibrado → Rendimiento | ventilador de la líquida 1140 → 1440 → 2100 RPM; bomba 2850 → 3180 → 3600 |
| Por defecto (líquido ~33 °C) | packs 1550, ventilador de la líquida 1500, bomba 3060 RPM |
| Guardar la bomba con un punto al 10 % | llega como 60 % |
| Reiniciar el daemon | se mantienen la curva guardada y el modo |
| Arrastrar un punto del editor | se mueve y no baja del mínimo (señales del gesto simuladas, sin ratón) |

Con las curvas siguiendo la CPU (modo Rendimiento, CPU a ~63 °C): el daemon lee las tres curvas
del comando, ventilador de la líquida 1980 y bomba 3600 RPM. Las cifras de la tabla son de cuando la
líquida y la bomba seguían el líquido. Copia de la configuración anterior:
`~/.config/lianli/config.json.antes-cpu`.

El 11-12-2026, con las curvas nuevas de «Por defecto» (59 / 65 / 95 %, líquido ~30 °C): packs ~1200,
ventilador de la líquida 1620 y bomba 3480 RPM. Copia de la configuración anterior:
`~/.config/lianli/config.json.antes-medir`.

`npm test` cubre curvas, modos, cliente, textos del menú y `reset-aio.py`.

## Sin comprobar

- El menú y el editor con el código nuevo: GNOME Shell lo carga al volver a iniciar sesión.
- La espera al permiso de `reset-aio.py` durante un arranque real: el fallo del descriptor no se
  puede provocar. Si la líquida desaparece del menú, mirar `journalctl --user -u lianli-daemon -b`.

Ver también [decisiones](DECISIONES.md) y [protocolo](PROTOCOLO.md).
