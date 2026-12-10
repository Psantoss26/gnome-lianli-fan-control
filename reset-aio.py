#!/usr/bin/env python3
"""Reinicia por USB la Galahad II Vision cuando arranca con el descriptor cortado.

A veces su firmware anuncia un descriptor HID de 59 bytes cuando mide 62. El kernel
lo rechaza, no crea /dev/hidraw y lianli-daemon no la encuentra. Un reinicio USB
hace que se vuelva a presentar bien. No necesita root.

Con --check solo dice a qué dispositivo reiniciaría.
"""
import errno
import fcntl
import os
import sys
import time
from pathlib import Path

SYSFS = "/sys/bus/usb/devices"
ID = ("0416", "7395")
CORTADO = b"\x22\x3b\x00"  # descriptor de informes de 59 bytes
USBDEVFS_RESET = 0x5514


def rotas(sysfs):
    """Nodos /dev/bus/usb de las líquidas que anuncian el descriptor cortado."""
    nodos = []
    for d in Path(sysfs).iterdir():
        try:
            ids = tuple((d / f).read_text().strip() for f in ("idVendor", "idProduct"))
            if ids == ID and CORTADO in (d / "descriptors").read_bytes():
                bus, dev = (int((d / f).read_text()) for f in ("busnum", "devnum"))
                nodos.append(f"/dev/bus/usb/{bus:03}/{dev:03}")
        except OSError:
            continue  # interfaces y dispositivos que desaparecen mientras se miran
    return nodos


def abrir(nodo, plazo=15):
    """Abre el nodo USB esperando al permiso, que al iniciar sesión llega algo tarde."""
    limite = time.monotonic() + plazo
    while True:
        try:
            return os.open(nodo, os.O_RDWR)
        except PermissionError:
            if time.monotonic() >= limite:
                raise
            time.sleep(0.2)


def reiniciar(nodo):
    fd = abrir(nodo)
    try:
        fcntl.ioctl(fd, USBDEVFS_RESET, 0)
    except OSError as e:
        if e.errno != errno.ENODEV:  # ENODEV: se ha vuelto a enumerar, que es lo buscado
            raise
    finally:
        os.close(fd)


def main():
    if sys.argv[1:2] == ["--check"]:
        print("\n".join(rotas(sys.argv[2] if len(sys.argv) > 2 else SYSFS)))
        return
    for _ in range(3):
        nodos = rotas(SYSFS)
        if not nodos:
            return
        for nodo in nodos:
            print(f"Descriptor cortado: reinicio {nodo}")
            reiniciar(nodo)
        time.sleep(5)  # tiempo para enumerarse y recibir permisos
    if rotas(SYSFS):
        sys.exit("La líquida sigue con el descriptor cortado tras 3 reinicios.")


if __name__ == "__main__":
    main()
