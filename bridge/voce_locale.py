"""Servizio vocale LOCALE per Guardian HQ: trascrive l'audio con sherpa-onnx + Parakeet sul PC, senza internet.

  python bridge/guardian_bridge.py voce          (oppure: python bridge/voce_locale.py)

- Ascolta SOLO su 127.0.0.1 (mai sulla rete). Nessun comando eseguibile: riceve audio WAV e restituisce testo.
- Accetta solo le origini dell'HQ (GUARDIAN_HQ_ORIGINI, separate da virgola) e risponde al controllo
  "Private Network Access" di Chrome. Senza intestazione Origin ammessa la richiesta viene rifiutata.
- Modello: GUARDIAN_VOCE_MODELLO (cartella con encoder/decoder/joiner/tokens), di default quello già scaricato
  per la plancia locale in ~/.claude/guardian/modelli/.
"""
from __future__ import annotations

import io
import json
import os
import sys
import threading
import wave
from array import array
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Callable

PORTA = int(os.environ.get("GUARDIAN_VOCE_PORTA", "8765"))
MAX_BYTES = 4 * 1024 * 1024
ORIGINI_DEFAULT = "https://guardian-nexo.pages.dev,http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173,http://127.0.0.1:4173"
MODELLO_DEFAULT = Path.home() / ".claude" / "guardian" / "modelli" / "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"

Riconoscitore = Callable[[list[float], int], str]


def leggi_wav(dati: bytes) -> tuple[list[float], int]:
    """WAV PCM 16 bit mono → campioni float in [-1, 1] e frequenza."""
    with wave.open(io.BytesIO(dati)) as w:
        if w.getsampwidth() != 2 or w.getnchannels() != 1:
            raise ValueError("serve un WAV mono a 16 bit")
        sr, frame = w.getframerate(), w.readframes(w.getnframes())
    campioni = array("h", frame)
    if sys.byteorder == "big":
        campioni.byteswap()
    return [c / 32768.0 for c in campioni], sr


def sherpa(modello: Path = MODELLO_DEFAULT) -> tuple[Riconoscitore | None, str]:
    """Riconoscitore sherpa-onnx (Parakeet, transducer NeMo). (None, motivo) se non disponibile."""
    try:
        import sherpa_onnx  # noqa: PLC0415
    except ImportError:
        return None, "sherpa-onnx non installato (pip install sherpa-onnx)"
    trova = lambda pref: next((str(p) for p in sorted(modello.glob(f"{pref}*.onnx"))), "")  # noqa: E731
    enc, dec, joi, tok = trova("encoder"), trova("decoder"), trova("joiner"), modello / "tokens.txt"
    if not (enc and dec and joi and tok.exists()):
        return None, f"modello non trovato in {modello}"
    rec = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=enc, decoder=dec, joiner=joi, tokens=str(tok),
                                                       model_type="nemo_transducer", num_threads=2)
    lock = threading.Lock()

    def riconosci(campioni: list[float], sr: int) -> str:
        with lock:
            s = rec.create_stream()
            s.accept_waveform(sr, campioni)
            rec.decode_stream(s)
            return s.result.text.strip()
    return riconosci, "sherpa-onnx + Parakeet (locale)"


VOCE_MODELLO = Path(os.environ.get("GUARDIAN_VOCE_TTS", Path.home() / ".claude" / "guardian" / "modelli" / "vits-piper-it_IT-riccardo-x_low"))
MAX_TESTO = 600
_voce: dict = {}
_voce_lock = threading.Lock()


def voce_pronta() -> bool:
    """Voce italiana maschile (Piper "riccardo") sul PC: serve il modello + sherpa-onnx + espeak-ng per i fonemi."""
    import importlib.util  # noqa: PLC0415
    return (any(VOCE_MODELLO.glob("*.onnx")) and importlib.util.find_spec("sherpa_onnx") is not None
            and importlib.util.find_spec("espeakng_loader") is not None)


def _carica_voce() -> dict:
    # caricata una volta sola: poi ogni frase costa ~0,2 s invece dei ~10 s di Voicebox
    import ctypes  # noqa: PLC0415

    import espeakng_loader  # noqa: PLC0415
    import sherpa_onnx  # noqa: PLC0415
    if not voce_pronta():
        raise OSError(f"voce non trovata in {VOCE_MODELLO}")
    lib = ctypes.CDLL(espeakng_loader.get_library_path())
    lib.espeak_TextToPhonemes.restype = ctypes.c_char_p
    lib.espeak_TextToPhonemes.argtypes = [ctypes.POINTER(ctypes.c_char_p), ctypes.c_int, ctypes.c_int]
    if lib.espeak_Initialize(2, 0, str(VOCE_MODELLO).encode(), 0) <= 0 or lib.espeak_SetVoiceByName(b"it") != 0:
        raise OSError("espeak-ng non parte")
    onnx = next(iter(sorted(VOCE_MODELLO.glob("*.onnx"))))
    vits = sherpa_onnx.OfflineTtsVitsModelConfig(model=str(onnx), tokens=str(VOCE_MODELLO / "tokens.txt"),
                                                 data_dir=str(VOCE_MODELLO / "espeak-ng-data"))
    return {"lib": lib, "sherpa": sherpa_onnx,
            "tts": sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(vits=vits, num_threads=4)))}


def sintetizza(testo: str) -> tuple[bytes, str]:
    """Testo → WAV con la voce di Guardian, tutto sul PC. sherpa-onnx 2.x non ha più espeak dentro: i fonemi li dà espeak-ng."""
    import ctypes  # noqa: PLC0415
    with _voce_lock:  # espeak-ng non è thread-safe
        if not _voce:
            _voce.update(_carica_voce())
        buf, parti = ctypes.c_char_p(testo[:MAX_TESTO].encode()), []
        while buf.value:
            parti.append((_voce["lib"].espeak_TextToPhonemes(ctypes.byref(buf), 1, 0x02) or b"").decode())
        g = _voce["sherpa"].GenerationConfig()
        g.sid, g.speed, g.phoneme_codepoints = 0, 1.0, [[ord(c) for c in " ".join(parti)]]
        a = _voce["tts"].generate(testo, g)
    if not a.sample_rate or not len(a.samples):
        raise OSError("sintesi vuota")
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(a.sample_rate)
        w.writeframes(array("h", (int(max(-1.0, min(1.0, x)) * 32767) for x in a.samples)).tobytes())
    return out.getvalue(), "audio/wav"



def crea_server(riconosci: Riconoscitore | None, motivo: str, porta: int = PORTA, origini: set[str] | None = None) -> ThreadingHTTPServer:
    origini = origini or {o.strip() for o in os.environ.get("GUARDIAN_HQ_ORIGINI", ORIGINI_DEFAULT).split(",") if o.strip()}

    class Gestore(BaseHTTPRequestHandler):
        server_version = "GuardianVoce/1"

        def log_message(self, *a):  # niente audio né testo nei log
            pass

        def _origine_ok(self) -> bool:
            return self.headers.get("Origin", "") in origini

        def _intestazioni(self):
            self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin", ""))
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            if self.headers.get("Access-Control-Request-Private-Network") == "true":
                self.send_header("Access-Control-Allow-Private-Network", "true")

        def _json(self, codice: int, dati: dict):
            corpo = json.dumps(dati).encode()
            self.send_response(codice)
            if self._origine_ok():
                self._intestazioni()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(corpo)))
            self.end_headers()
            self.wfile.write(corpo)

        def do_OPTIONS(self):
            if not self._origine_ok():
                self.send_response(403); self.end_headers(); return
            self.send_response(204); self._intestazioni(); self.end_headers()

        def do_GET(self):
            if not self._origine_ok():
                return self._json(403, {"errore": "origine non ammessa"})
            if self.path != "/stato":
                return self._json(404, {"errore": "sconosciuto"})
            self._json(200, {"pronto": riconosci is not None, "motore": motivo, "privato": True, "parla": voce_pronta()})

        def do_POST(self):
            if not self._origine_ok():
                return self._json(403, {"errore": "origine non ammessa"})
            if self.path == "/parla":  # sintesi con la voce di Guardian (Piper locale): niente testo nei log
                n = int(self.headers.get("Content-Length") or 0)
                if not 0 < n <= 4 * MAX_TESTO:
                    return self._json(413, {"errore": "testo vuoto o troppo lungo"})
                try:
                    testo = str(json.loads(self.rfile.read(n)).get("testo") or "").strip()
                    if not testo:
                        return self._json(400, {"errore": "testo vuoto"})
                    audio, tipo = sintetizza(testo)
                except (OSError, ValueError) as e:
                    return self._json(503, {"errore": str(e)[:200]})
                self.send_response(200); self._intestazioni()
                self.send_header("Content-Type", tipo); self.send_header("Content-Length", str(len(audio))); self.end_headers()
                self.wfile.write(audio)
                return None
            if self.path != "/trascrivi" or riconosci is None:
                return self._json(503 if riconosci is None else 404, {"errore": motivo if riconosci is None else "sconosciuto"})
            n = int(self.headers.get("Content-Length") or 0)
            if not 44 < n <= MAX_BYTES:
                return self._json(413, {"errore": "audio vuoto o troppo lungo"})
            try:
                campioni, sr = leggi_wav(self.rfile.read(n))
                return self._json(200, {"testo": riconosci(campioni, sr)})
            except (ValueError, wave.Error, EOFError) as e:
                return self._json(400, {"errore": str(e)})

    return ThreadingHTTPServer(("127.0.0.1", porta), Gestore)


def main() -> int:
    riconosci, motivo = sherpa(Path(os.environ.get("GUARDIAN_VOCE_MODELLO", MODELLO_DEFAULT)))
    srv = crea_server(riconosci, motivo)
    if voce_pronta():  # carica la voce subito: la prima risposta non aspetta 1,5 s
        threading.Thread(target=sintetizza, args=("Pronto.",), daemon=True).start()
    print(f"Voce locale di Guardian su http://127.0.0.1:{srv.server_address[1]} · {motivo}")
    if riconosci is None:
        print("Il servizio risponde ma non può trascrivere finché il motore non è pronto.", file=sys.stderr)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("Voce locale fermata.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
