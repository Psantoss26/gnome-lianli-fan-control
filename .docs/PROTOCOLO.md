# Protocolo de lianli-daemon que usa la extensión

Comprobado contra `lianli-daemon` 1.3.5 en este equipo (10-12-2026), con GNOME Shell 50.1.
El código está en `lianli-fan-control@psantoss26/lib/client.js` y `gio.js`.

Socket Unix en `$XDG_RUNTIME_DIR/lianli-daemon.sock`. Una conexión por petición: se envía una
línea JSON y se recibe otra.

## Lecturas

```json
{"method":"GetTelemetry"}
{"status":"ok","data":{"coolant_temps":{"hid:0416:7395:1-8.1":35.9},"fan_rpms":{"…":[960]},"pump_rpms":{"…":2760}}}
```

También se usan `ListDevices` (qué es pack y qué es líquida: `has_fan`, `has_pump`),
`ListSensors` (CPU y GPU), `GetConfig` y `GetDaemonInfo`. Un fallo llega como
`{"status":"error","message":"…"}`.

## Escritura

Solo `SetConfig`, con la configuración entera y envuelta en `Guarded`. El `guard` repite lo que
acaba de devolver `GetDaemonInfo` (`version`, `protocol_version`, `instance_id`):

```json
{"method":"Guarded","params":{
  "guard":{"client_version":"1.3.5","protocol_version":1,"instance_id":"…"},
  "request":{"method":"SetConfig","params":{"config":{
    "fan_curves":[{"name":"panel-silent-pump",
      "temp_source":{"type":"wireless_coolant","device_id":"hid:0416:7395:1-8.1"},
      "curve":[[30,60],[38,70],[45,85],[50,100]]}]
  }}}}}
```

El ejemplo está recortado: enviar solo eso borraría el resto de la configuración. Se parte
siempre de lo que devuelve `GetConfig`. El daemon la guarda en `~/.config/lianli/config.json`.
