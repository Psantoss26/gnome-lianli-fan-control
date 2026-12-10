#!/usr/bin/env bash
# Instala la extensión para tu usuario y deja lianli-daemon activo al inicio.
set -euo pipefail
cd "$(dirname "$0")"
UUID="lianli-fan-control@psantoss26"
EXT="$HOME/.local/share/gnome-shell/extensions/$UUID"

command -v nvidia-smi >/dev/null || { echo "Falta nvidia-smi." >&2; exit 1; }

# Antes de arrancar el daemon, reinicia la líquida si viene con el descriptor cortado.
# El «-» evita que un fallo aquí deje los ventiladores sin daemon.
DROPIN="$HOME/.config/systemd/user/lianli-daemon.service.d"
mkdir -p "$DROPIN"
printf '[Service]\nExecStartPre=-/usr/bin/python3 -I "%s/reset-aio.py"\n' "$PWD" > "$DROPIN/reset-aio.conf"
systemctl --user daemon-reload
systemctl --user enable --now lianli-daemon.service

mkdir -p "$(dirname "$EXT")"
if [[ -e "$EXT" && ! -L "$EXT" ]]; then
    echo "Ya existe $EXT y no es un enlace; bórralo a mano para reinstalar." >&2
    exit 1
fi
ln -sfn "$PWD/$UUID" "$EXT"
if ! gnome-extensions enable "$UUID" 2>/dev/null; then
    # Añade o quita el UUID de una lista de gsettings.
    lista() {
        local actual nueva
        actual="$(gsettings get org.gnome.shell "$1")"
        nueva="$(python3 -c "import ast,sys;l=[x for x in ast.literal_eval(sys.argv[1].replace('@as ','')) if x!=sys.argv[2]];l+=[sys.argv[2]]*(sys.argv[3]=='poner');print(l)" "$actual" "$UUID" "$2")"
        gsettings set org.gnome.shell "$1" "$nueva"
    }
    lista enabled-extensions poner
    lista disabled-extensions quitar
    echo "En Wayland, cierra sesión y vuelve a entrar para ver el icono."
fi
echo "Instalado."
