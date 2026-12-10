# Prueba de lian-li-linux 1.3.5 (10-12-2026, Ubuntu 26.04)

**Resultado: funciona.** Detecta los tres grupos de ventiladores y la líquida, lee las RPM y cambia las velocidades.

| Medida (RPM)             | Al empezar | 90 % (bomba 85 %) | 60 % (bomba 70 %) | Al terminar |
|--------------------------|-----------:|------------------:|------------------:|------------:|
| Pack de 2                |       1560 |              1800 |              1220 |        1570 |
| Pack de 1                |       1550 |              1795 |              1220 |        1566 |
| Ventilador de la líquida |  1500-1560 |              2280 |              1500 |        1620 |
| Bomba                    |  3000-3030 |              3240 |              2760 |        2970 |

Temperaturas durante la prueba: líquido 32,6-33 °C, CPU 50-55 °C.

## A tener en cuenta
- Las órdenes que cambian algo van envueltas en `Guarded` (versión, protocolo e `instance_id` de `GetDaemonInfo`). Sin eso: `daemon.request.incompatibleClient`.
- El equipo conserva el último valor recibido al quitar el control. Se reajustó a mano antes de soltarlo.
- Un aviso en el registro: un pack informó de un canal de radio ya usado por otro. No afectó a las lecturas.
- `lianli-daemon` queda en marcha, sin activar al inicio. Para quitar todo: `sudo apt remove lian-li-linux`.
