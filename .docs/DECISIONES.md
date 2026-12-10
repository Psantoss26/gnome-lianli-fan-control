# Decisiones

## 2026-12-10

- **El daemon es el único almacén.** Las 9 curvas (3 modos × 3 papeles) viven en su configuración con el prefijo `panel-`; el modo activo es el que referencian los grupos. La extensión no guarda estado propio.
- **El menú solo habla con el socket, y solo mientras está abierto.** Nada de `nvidia-smi` dentro de `gnome-shell`: sondearlo ya causó microcortes del ratón.
- **La mayor de CPU y GPU se calcula con un comando** que ejecuta el daemon como fuente de temperatura. Falla a propósito si falta una lectura.
- **La interpolación la hace el daemon;** el editor solo guarda puntos.
- **La líquida se configura en `aio`, los packs en `fans`.** El daemon mueve la líquida a `aio` al arrancar; escribirla en `fans` dejaba dos órdenes a la vez. El % de bomba allí es sobre 800–3600 RPM.
