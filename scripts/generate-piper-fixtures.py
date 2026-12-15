"""Optional offline comparison using the pinned public Albanian Piper voice."""
import io
import json
from pathlib import Path
import random
import struct
import sys
import time
import wave

root = Path(".taxidock-bench")
sys.path.insert(0, str(root / "piper-python"))
from piper_tts.voice import PiperVoice

target = root / "audio-piper"
target.mkdir(parents=True, exist_ok=True)
started = time.perf_counter()
voice = PiperVoice.load(root / "piper-voice" / "sq_AL-edon-medium.onnx")
report = {"initializationMs": round((time.perf_counter() - started) * 1000), "cases": []}
cases = json.loads(Path("benchmark/fixtures.json").read_text(encoding="utf-8"))["speech"]
for index, case in enumerate(cases):
    if case["language"] != "sq":
        continue
    started = time.perf_counter()
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as output:
        voice.synthesize_wav(case["text"], output)
    synth_ms = round((time.perf_counter() - started) * 1000)
    buffer.seek(0)
    with wave.open(buffer, "rb") as source:
        params = source.getparams()
        pcm = list(struct.unpack(f"<{params.nframes}h", source.readframes(params.nframes)))
    if case["condition"] == "traffic":
        rng = random.Random(index)
        noise = 0.0
        for position, sample in enumerate(pcm):
            noise = (0.96 * noise) + (0.04 * rng.uniform(-1.0, 1.0))
            pcm[position] = max(-32768, min(32767, round(sample * 0.48 + 7200 * noise)))
    with wave.open(str(target / (case["id"] + ".wav")), "wb") as output:
        output.setparams(params)
        output.writeframes(struct.pack(f"<{len(pcm)}h", *pcm))
    report["cases"].append({"id": case["id"], "synthesisMs": synth_ms, "durationSeconds": len(pcm) / params.framerate})
print(json.dumps(report))
(root / "report-piper-synthesis.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
