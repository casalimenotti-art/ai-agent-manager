"""Telemetria del PC con la sola libreria standard: RAM totale/usata, CPU % dall'ultima lettura, RAM di Ollama."""
from __future__ import annotations

import ctypes
import json
import os
import urllib.request

_prima: tuple[int, int] | None = None  # (tempo inattivo, tempo totale) della lettura precedente, per la CPU %


def _ram_cpu_windows() -> tuple[int, int, tuple[int, int]]:
    class Mem(ctypes.Structure):
        _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong), ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong), ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong), ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
    m = Mem(); m.dwLength = ctypes.sizeof(Mem)
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
    idle, kernel, user = (ctypes.c_ulonglong() for _ in range(3))
    ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kernel), ctypes.byref(user))
    return m.ullTotalPhys, m.ullTotalPhys - m.ullAvailPhys, (idle.value, kernel.value + user.value)  # kernel include già idle


def _ram_cpu_linux() -> tuple[int, int, tuple[int, int]]:
    info = {r.split(":")[0]: int(r.split()[1]) * 1024 for r in open("/proc/meminfo") if r.split()[1:2]}
    campi = [int(x) for x in open("/proc/stat").readline().split()[1:]]
    return info["MemTotal"], info["MemTotal"] - info.get("MemAvailable", info["MemFree"]), (campi[3] + campi[4], sum(campi))


def cpu_pct(prima: tuple[int, int] | None, ora: tuple[int, int]) -> float | None:
    """Percentuale di CPU occupata tra due letture (inattivo, totale); None alla prima lettura o senza differenza."""
    if not prima or ora[1] <= prima[1]:
        return None
    return round(100 * (1 - (ora[0] - prima[0]) / (ora[1] - prima[1])), 1)


def ollama_mb(url: str = "http://127.0.0.1:11434/api/ps") -> int | None:
    """RAM occupata dai modelli Ollama caricati adesso; None se Ollama non è acceso."""
    try:
        with urllib.request.urlopen(url, timeout=1) as r:
            return sum(int(m.get("size", 0)) for m in json.load(r).get("models", [])) // 2**20
    except (OSError, ValueError):
        return None


def leggi() -> dict:
    global _prima
    try:
        tot, usata, tempi = _ram_cpu_windows() if os.name == "nt" else _ram_cpu_linux()
    except (OSError, AttributeError, KeyError, ValueError):
        return {}
    dati = {"ram_tot_mb": tot // 2**20, "ram_usata_mb": usata // 2**20, "cpu_pct": cpu_pct(_prima, tempi), "ollama_mb": ollama_mb()}
    _prima = tempi
    return {k: v for k, v in dati.items() if v is not None}
