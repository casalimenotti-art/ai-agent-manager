"""pc.py: comandare il PC Windows con pochi token. Nessuna dipendenza oltre a Pillow (già installato).

Si scrive una volta, poi l'agente lancia solo comandi corti invece di riscrivere codice ogni volta:
  python strumenti/pc.py foto [--scala 0.4] [--zona x0 y0 x1 y1] [--grigio]   screenshot piccolo (pochi token)
  python strumenti/pc.py cambiato                                            "si"/"no": lo schermo è cambiato dall'ultima foto?
  python strumenti/pc.py clic X Y [--destro] [--doppio]                      coordinate dello SCHERMO VERO
  python strumenti/pc.py muovi X Y | trascina X1 Y1 X2 Y2 | rotella N (N>0 su, N<0 giù)
  python strumenti/pc.py scrivi "testo"                                      scrive testo (anche accenti)
  python strumenti/pc.py tasto ctrl+s | invio | esc | alt+tab | win+d ...
  python strumenti/pc.py finestre                                            titoli delle finestre visibili
  python strumenti/pc.py attiva "parte del titolo"                           porta in primo piano una finestra
  python strumenti/pc.py dove                                                posizione del mouse e misura dello schermo
Coordinate: la foto stampa la scala; X vero = X sulla foto / scala (+ inizio zona).
Sicurezza: ogni azione finisce in ~/.guardian/pc/azioni.log; mouse nell'angolo in alto a sinistra = blocco (come pyautogui).
"""
from __future__ import annotations

import ctypes
import hashlib
import sys
import time
from ctypes import wintypes
from pathlib import Path

CARTELLA = Path.home() / ".guardian" / "pc"
user32 = ctypes.WinDLL("user32", use_last_error=True)
try:  # pixel veri anche con lo zoom di Windows al 125-150%
    ctypes.WinDLL("shcore").SetProcessDpiAwareness(2)
except (OSError, AttributeError):
    user32.SetProcessDPIAware()

MOUSE_MOVE, MOUSE_ABS = 0x0001, 0x8000
SX, DX, SDOWN, SUP = 0x0002, 0x0004, 0x0008, 0x0010
ROTELLA, KEYUP, UNICODE = 0x0800, 0x0002, 0x0004
TASTI = {"invio": 0x0D, "enter": 0x0D, "esc": 0x1B, "tab": 0x09, "spazio": 0x20, "canc": 0x2E, "del": 0x2E,
         "backspace": 0x08, "su": 0x26, "giu": 0x28, "sinistra": 0x25, "destra": 0x27, "home": 0x24, "fine": 0x23,
         "pagsu": 0x21, "paggiu": 0x22, "ctrl": 0x11, "alt": 0x12, "shift": 0x10, "maiusc": 0x10, "win": 0x5B,
         **{f"f{i}": 0x6F + i for i in range(1, 13)}}


class _MI(ctypes.Structure):
    _fields_ = [("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD), ("dwFlags", wintypes.DWORD),
                ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.c_size_t)]


class _KI(ctypes.Structure):
    _fields_ = [("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD),
                ("dwExtraInfo", ctypes.c_size_t)]


class _U(ctypes.Union):
    _fields_ = [("mi", _MI), ("ki", _KI), ("pad", ctypes.c_byte * 32)]


class _IN(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("u", _U)]


def _invia(*voci: _IN) -> None:
    arr = (_IN * len(voci))(*voci)
    user32.SendInput(len(voci), arr, ctypes.sizeof(_IN))


def _mouse(flag: int, dati: int = 0) -> _IN:
    return _IN(0, _U(mi=_MI(0, 0, dati, flag, 0, 0)))


def _tastiera(vk: int = 0, scan: int = 0, flag: int = 0) -> _IN:
    return _IN(1, _U(ki=_KI(vk, scan, flag, 0, 0)))


def schermo() -> tuple[int, int]:
    return user32.GetSystemMetrics(0), user32.GetSystemMetrics(1)


def dove() -> tuple[int, int]:
    p = wintypes.POINT()
    user32.GetCursorPos(ctypes.byref(p))
    return p.x, p.y


def _controlla_blocco() -> None:
    if dove() == (0, 0):  # via d'uscita per la persona: mouse nell'angolo
        raise SystemExit("BLOCCO: mouse nell'angolo in alto a sinistra, azione annullata.")


def _log(testo: str) -> None:
    CARTELLA.mkdir(parents=True, exist_ok=True)
    with open(CARTELLA / "azioni.log", "a", encoding="utf-8") as f:
        f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {testo}\n")


def muovi(x: int, y: int) -> None:
    _controlla_blocco()
    user32.SetCursorPos(int(x), int(y))


def clic(x: int, y: int, destro: bool = False, doppio: bool = False) -> None:
    muovi(x, y)
    giu, su = (DX, 0x0010) if destro else (SX, 0x0004)
    for _ in range(2 if doppio else 1):
        _invia(_mouse(giu), _mouse(su))
        time.sleep(0.05)


def trascina(x1: int, y1: int, x2: int, y2: int) -> None:
    muovi(x1, y1); _invia(_mouse(SX)); time.sleep(0.1)
    for i in range(1, 11):
        user32.SetCursorPos(int(x1 + (x2 - x1) * i / 10), int(y1 + (y2 - y1) * i / 10)); time.sleep(0.02)
    _invia(_mouse(0x0004))


def rotella(n: int) -> None:
    _controlla_blocco()
    _invia(_mouse(ROTELLA, ctypes.c_uint32(int(n) * 120).value))


def scrivi(testo: str) -> None:
    _controlla_blocco()
    b = testo.encode("utf-16-le")
    for i in range(0, len(b), 2):  # unità UTF-16: anche emoji e lettere accentate
        u = int.from_bytes(b[i:i + 2], "little")
        _invia(_tastiera(scan=u, flag=UNICODE), _tastiera(scan=u, flag=UNICODE | KEYUP))
        time.sleep(0.004)


def tasto(combo: str) -> None:
    _controlla_blocco()
    vks = []
    for p in combo.lower().split("+"):
        if p in TASTI:
            vks.append(TASTI[p])
        elif len(p) == 1:
            vks.append(user32.VkKeyScanW(ord(p)) & 0xFF)
        else:
            raise SystemExit(f"Tasto sconosciuto: {p}")
    _invia(*[_tastiera(vk) for vk in vks])
    _invia(*[_tastiera(vk, flag=KEYUP) for vk in reversed(vks)])


def finestre() -> list[str]:
    titoli: list[str] = []
    PROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def raccogli(h, _):
        if user32.IsWindowVisible(h):
            n = user32.GetWindowTextLengthW(h)
            if n:
                b = ctypes.create_unicode_buffer(n + 1); user32.GetWindowTextW(h, b, n + 1)
                titoli.append(b.value)
        return True
    user32.EnumWindows(PROC(raccogli), 0)
    return titoli


def attiva(parte: str) -> str:
    trovata = None
    PROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def cerca(h, _):
        nonlocal trovata
        n = user32.GetWindowTextLengthW(h)
        if n and user32.IsWindowVisible(h):
            b = ctypes.create_unicode_buffer(n + 1); user32.GetWindowTextW(h, b, n + 1)
            if parte.lower() in b.value.lower():
                trovata = (h, b.value); return False
        return True
    user32.EnumWindows(PROC(cerca), 0)
    if not trovata:
        raise SystemExit(f"Nessuna finestra contiene «{parte}».")
    user32.ShowWindow(trovata[0], 9); user32.SetForegroundWindow(trovata[0])
    return trovata[1]


def foto(scala: float = 0.4, zona: tuple[int, int, int, int] | None = None, grigio: bool = False) -> str:
    from PIL import ImageGrab
    img = ImageGrab.grab(bbox=zona, all_screens=False)
    CARTELLA.mkdir(parents=True, exist_ok=True)
    (CARTELLA / "ultima.hash").write_text(hashlib.md5(img.tobytes()).hexdigest())
    img = img.resize((max(1, int(img.width * scala)), max(1, int(img.height * scala))))
    if grigio:
        img = img.convert("L")
    p = CARTELLA / "foto.png"
    img.save(p, optimize=True)
    ox, oy = (zona[0], zona[1]) if zona else (0, 0)
    return f"{p} {img.width}x{img.height} scala={scala} origine={ox},{oy}"


def cambiato() -> bool:
    from PIL import ImageGrab
    vecchio = CARTELLA / "ultima.hash"
    nuovo = hashlib.md5(ImageGrab.grab().tobytes()).hexdigest()
    return not vecchio.exists() or vecchio.read_text() != nuovo


def main(a: list[str]) -> int:
    if not a:
        print(__doc__); return 0
    cmd, r = a[0], a[1:]
    num = lambda i: int(float(r[i]))  # noqa: E731
    if cmd == "foto":
        scala = float(r[r.index("--scala") + 1]) if "--scala" in r else 0.4
        zona = tuple(int(r[r.index("--zona") + 1 + i]) for i in range(4)) if "--zona" in r else None
        print(foto(scala, zona, "--grigio" in r)); return 0
    if cmd == "cambiato":
        print("si" if cambiato() else "no"); return 0
    if cmd == "dove":
        print(*dove(), "schermo", *schermo()); return 0
    if cmd == "finestre":
        print("\n".join(finestre())); return 0
    _log(" ".join(a) if cmd != "scrivi" else f"scrivi ({len(r[0]) if r else 0} caratteri)")  # il testo scritto non va nel log
    if cmd == "clic":
        clic(num(0), num(1), "--destro" in r, "--doppio" in r)
    elif cmd == "muovi":
        muovi(num(0), num(1))
    elif cmd == "trascina":
        trascina(num(0), num(1), num(2), num(3))
    elif cmd == "rotella":
        rotella(num(0))
    elif cmd == "scrivi":
        scrivi(" ".join(r))
    elif cmd == "tasto":
        tasto(r[0])
    elif cmd == "attiva":
        print(attiva(" ".join(r)))
    else:
        print(f"Comando sconosciuto: {cmd}\n{__doc__}"); return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
