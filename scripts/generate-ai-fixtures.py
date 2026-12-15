"""Development-only synthetic benchmark samples. No speech engine ships with TaxiDock."""
import ctypes as c
import json
from pathlib import Path
import random
import struct
import sys
import wave

ROOT = Path(".taxidock-bench")
sys.path.insert(0, str(ROOT / "python"))
import espeakng_loader

espeakng_loader.make_library_available()
engine = espeakng_loader.load_library()
sample_rate = engine.espeak_Initialize(2, 0, str(Path(espeakng_loader.get_data_path()).parent).encode(), 0)
if sample_rate <= 0:
    raise RuntimeError("Unable to initialize eSpeak NG.")
callback_type = c.CFUNCTYPE(c.c_int, c.POINTER(c.c_short), c.c_int, c.c_void_p)
pcm = []


@callback_type
def capture(samples, size, events):
    if samples:
        pcm.extend(samples[:size])
    return 0


engine.espeak_SetSynthCallback(capture)
engine.espeak_Synth.argtypes = [c.c_void_p, c.c_size_t, c.c_uint, c.c_int, c.c_uint, c.c_uint, c.c_void_p, c.c_void_p]

target = ROOT / "audio"
target.mkdir(parents=True, exist_ok=True)
cases = json.loads(Path("benchmark/fixtures.json").read_text(encoding="utf-8"))["speech"]
for index, case in enumerate(cases):
    pcm.clear()
    variant = ("+f2" if index % 2 else "+m3")
    voice = (case["language"] + variant).encode()
    if engine.espeak_SetVoiceByName(voice) != 0:
        raise RuntimeError(f"No local synthetic voice for {voice!r}.")
    text = c.create_string_buffer(case["text"].encode("utf-8"))
    if engine.espeak_Synth(text, len(text), 0, 1, 0, 1, None, None) != 0:
        raise RuntimeError("Synthetic speech generation failed.")
    engine.espeak_Synchronize()
    rng = random.Random(index)
    if case["condition"] == "traffic":
        noise = 0.0
        for i, sample in enumerate(pcm):
            noise = (0.96 * noise) + (0.04 * rng.uniform(-1.0, 1.0))
            pcm[i] = max(-32768, min(32767, round(sample * 0.48 + 7200 * noise)))
    with wave.open(str(target / (case["id"] + ".wav")), "wb") as out:
        out.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
        out.writeframes(struct.pack(f"<{len(pcm)}h", *pcm))
    print(case["id"], round(len(pcm) / sample_rate, 2), "seconds")
