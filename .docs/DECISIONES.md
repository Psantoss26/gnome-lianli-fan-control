# Decisiones

## 2026-12-10

- **El daemon es el único almacén.** Las 12 curvas (4 modos × 3 papeles) viven en su configuración con el prefijo `panel-`; el modo activo es el que referencian los grupos. La extensión no guarda estado propio.
- **El menú solo habla con el socket, y solo mientras está abierto.** Nada de `nvidia-smi` dentro de `gnome-shell`: sondearlo ya causó microcortes del ratón.
- **Todas las curvas siguen la CPU** (antes: packs con la mayor de CPU y GPU; líquida y bomba con el líquido). La lee un comando que ejecuta el daemon y que falla a propósito si falta la lectura. La GPU ya no acelera ningún ventilador. Las curvas guardadas en grados de líquido se convierten al leerlas (30–50 °C de líquido → 40–85 °C de CPU), conservando los porcentajes.
- **La interpolación la hace el daemon;** el editor solo guarda puntos.
- **La líquida se configura en `aio`, los packs en `fans`.** El daemon mueve la líquida a `aio` al arrancar; escribirla en `fans` dejaba dos órdenes a la vez. El % de bomba allí es sobre 800–3600 RPM.
- **La líquida con descriptor cortado se arregla con un reinicio USB antes del daemon** (`reset-aio.py`). Su firmware alterna entre anunciar 62 bytes y 59; con 59 el kernel no crea `hidraw`. Se descartó `hid_backend: rusb`: abría el dispositivo, pero en ese estado no respondía. El script espera hasta 15 s al permiso sobre el USB: se concede al activarse la sesión, unas décimas después de arrancar el daemon. Se descartó una regla udev propia o añadir el usuario al grupo `lianli`, que piden root.
- **Mínimos fijos: 30 % en ventiladores y 60 % en bomba.** El editor no deja bajar de ahí y toda escritura vuelve a sanear las curvas antes de enviarlas.
- **El indicador de la barra lee el modo del archivo `~/.config/lianli/config.json`,** vigilado con `Gio.FileMonitor`. El daemon no avisa de cambios y así no se le sondea; la excepción a «solo el socket» es de lectura. Tres barras (1, 2 o 3 encendidas; las tres en gris en «Por defecto»), ocultas si la configuración no es un modo.
- **«Por defecto» es un cuarto juego de curvas, no `__mb_sync__`.** El daemon admite que packs y bomba sigan el PWM de la placa, pero aquí paraba los packs (0 RPM) y dejaba la bomba por debajo del 60 %. Sus curvas imitan unas velocidades medidas y se editan como las demás. El 11-12-2026 Pablo pidió cambiar la referencia: ya no es lo medido antes de instalar (packs ~1560, bomba ~3000), sino cómo iba el PC ese día con el control parado (packs ~1200, líquida ~1620, bomba ~3460).
