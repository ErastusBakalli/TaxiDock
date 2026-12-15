# Local AI benchmark and device acceptance

TaxiDock offers Albanian–English local translation for parked trials. The benchmark runs the same inference worker as the app, with pinned models, staged downloads, and an offline browser context. It reports per-case output, language ID, WER, chrF2, initialization and inference time, download size, and Windows browser process working sets.

## Model evaluation

| Task | Candidate and commercial-use status | Decision |
| --- | --- | --- |
| Transcription | Multilingual Whisper Tiny and Small. Upstream original release is MIT. The Hugging Face checkpoints list Apache-2.0. Both recognize the `sq` language token. | Tiny failed the Albanian smoke test. Small is the experimental download. [Original Whisper release](https://github.com/openai/whisper) · [Language tokens](https://github.com/openai/whisper/blob/main/whisper/tokenizer.py) · [Whisper Small ONNX export](https://huggingface.co/Xenova/whisper-small) |
| Language identification | The first Whisper decoder step ranks its language tokens. The winning token’s mass is conditional on the language tokens, with no calibration against native-driver recordings. | Auto mode is experimental. The user can select a fixed speaker language. |
| Machine translation | Meta M2M100 418M, MIT, with Xenova’s quantized ONNX export. Helsinki Marian models have Apache-2.0 directional checkpoints and are candidates for reducing RAM. | M2M100 runs locally in the pilot. NLLB-200 is excluded because its checkpoint uses a non-commercial license. [M2M100](https://huggingface.co/facebook/m2m100_418M) · [English → Albanian Marian](https://huggingface.co/Helsinki-NLP/opus-mt-en-sq) · [Albanian → English Marian](https://huggingface.co/Helsinki-NLP/opus-mt-sq-en) · [NLLB-200](https://huggingface.co/facebook/nllb-200-distilled-600M) |
| Speech output | Browser-installed voices flagged as local. Piper’s Albanian Edon voice is a candidate and its model card identifies its training sources as CC0. A browser Piper runtime and phonemizer need separate licensing and integration evaluation. | Use available local system voices. If Albanian playback is missing, show the translation as text. [Local voice API](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService) · [Edon voice card](https://huggingface.co/rhasspy/piper-voices/blob/main/sq/sq_AL/edon/medium/MODEL_CARD) |
| Voice activity detection | Adaptive local energy detector and MIT-licensed Silero ONNX VAD. | The current app uses the adaptive detector and silence timing without another download. Silero is a candidate for robust speech/noise separation. [Silero VAD](https://github.com/snakers4/silero-vad) |
| Inference runtime | Transformers.js under Apache-2.0 and ONNX Runtime Web under MIT. | The app uses one WASM thread. The harness can test WebGPU separately. [Transformers.js](https://github.com/huggingface/transformers.js) · [ONNX Runtime](https://github.com/microsoft/onnxruntime) |

## Measured Windows baseline

Microsoft Edge Chromium 159, Windows 11, Intel Core Ultra 7 155U. The harness switched the browser offline before initializing weights and observed zero external requests during inference. Speech samples use local eSpeak NG with alternating voice variants and a fixed-seed low-frequency noise overlay for the traffic cases. These seven short synthetic utterances and single-reference translation scores are regression fixtures. Native Albanian speakers and actual in-cab traffic remain to be tested.

| Item | Observed result |
| --- | --- |
| Whisper Tiny download | 43,613,734 bytes. 10.3 s from the public asset host in this run. |
| Whisper Small download | 251,875,316 bytes. 17.9 s from the public asset host in this run. |
| M2M100 download | 639,976,029 bytes. 34.8 s from the public asset host in the initial parallel staging run. |
| Shared ONNX runtime | 21,596,019 bytes before HTTP compression. The two app packs plus the runtime total 913,447,364 bytes. |
| Whisper Tiny, WASM | 1.79 s cold initialization. 1.45–2.78 s per forced-language utterance. Averaged per sentence, WER was 117% for the four Albanian samples and 36% for the three English samples. Auto mode identified 0/4 Albanian and 2/3 English samples. |
| Whisper Small, WASM | 2.30 s cold initialization, 10.75–19.22 s per forced-language utterance, and 9.38–29.92 s for auto detection plus transcription. Mean forced WER was 102% for Albanian and 0% for English. Auto mode identified 0/4 Albanian and 3/3 English samples. Browser working set rose from 0.95 GB before initialization to 1.90 GB after initialization and 4.34 GB after the run. |
| Whisper Small, WebGPU smoke test | 3.03 s cold initialization. On one Albanian airport clip, forced decoding took 65.01 s and returned unrelated text. Automatic detection took 27.73 s and returned no supported language. Browser working set after the test was 6.46 GB. WebGPU was excluded from the app runtime. |
| Piper Edon, native test only | 63,221,984-byte ONNX voice plus 6,208-byte configuration. The native Windows test took 2.20 s to initialize, 4.82 s on its first Albanian utterance and 0.28–0.57 s on three subsequent fixtures. Browser Piper playback remains unevaluated. |
| Whisper Small on four Piper Albanian clips | A real browser download installed the speech pack and shared runtime, 273,471,335 bytes, in 15.14 s. Inference then ran offline. Forced Albanian WER averaged 97.2%, and automatic mode identified 0/4 clips as Albanian. Inference took 11.47–34.36 s. |
| M2M100, WASM | 5.42 s cold initialization. 1.37–4.17 s per test case. 18/18 cases generated text. Browser process working set was 1.39 GB after staging, 3.71 GB after translation initialization and 3.34 GB after the translation run. These are aggregate browser snapshots, including browser and cache effects. They are not peak model allocations. |

The joint WASM worker initialized both app models in 6.17 s and completed one segmented English luggage utterance through transcription and Albanian translation in 22.73 s. The transcript matched the English reference. The browser working set was 4.45 GB after initialization and 6.11 GB after the turn. No external requests occurred. The test used a fixed English speaker and skipped physical audio playback.

**Pilot decision.** Typed local translation is usable for the Albanian–English trial with the review safeguards below. Hands-free mode remains an explicit experiment. The Albanian speech results, turn latency and browser memory measurements are insufficient to qualify it for routine driver use. The reported working sets are snapshots for one benchmark host.

### Translation directions

Mean sentence chrF2 at character orders 1–6, without whitespace. The initial Albanian–English directions have four cases each. The other pairs have one payment sentence per direction, which is too narrow for enabling them in the product.

| Pair | Albanian → other | Other → Albanian |
| --- | ---: | ---: |
| English | 77.7 | 71.1 |
| Italian | 100.0 | 100.0 |
| German | 83.0 | 100.0 |
| French | 63.1 | 100.0 |
| Greek | 100.0 | 100.0 |
| Spanish | 100.0 | 100.0 |

The model rendered “Please stop in a safe place” as “Please stay in a safe place” in Albanian and changed the meaning of the address example despite retaining its digits. TaxiDock gives exact curated matches priority and withholds other sensitive address, fare, quantity and emergency output. These checks are conservative heuristics. They do not provide calibrated translation confidence or guarantee that an utterance was correctly transcribed.

## Reproduce

Run these commands from the repository. The preparation command downloads static files by revision into the ignored `.taxidock-bench` directory. Speech fixture generation requires Python and the test-only eSpeak loader. On Windows, use Edge or install Playwright Chromium and omit the browser environment variable.

```powershell
npm.cmd ci
python -m pip install --target .taxidock-bench/python espeakng-loader==0.2.4
python scripts/generate-ai-fixtures.py
npm.cmd run benchmark:prepare -- speech speechTiny translation
npm.cmd run benchmark:build
$env:TAXIDOCK_TEST_BROWSER='msedge'
npm.cmd run benchmark:run -- speech speechTiny translation
npm.cmd run benchmark:run -- speech webgpu --quick
```

The joint worker test and optional Albanian Piper comparison use these commands.

```powershell
npm.cmd run benchmark:run -- speech translation --joint
python -m pip install --target .taxidock-bench/piper-python piper-tts==1.9.1
npm.cmd run benchmark:prepare -- piper
python scripts/generate-piper-fixtures.py
npm.cmd run benchmark:run -- speech --piper
```

The harness writes JSON to `.taxidock-bench/report-*.json`. Reference runs are preserved under [benchmark/results](benchmark/results). The default uses locally staged model files to reproduce offline tests without repeated public downloads. Add `--upstream` to deliberately exercise the real download path. The benchmark build is isolated from the production `dist/` folder.

## Physical iPhone 16 Pro Max checklist

**Status: pending.** Record the iOS version, Safari version, install mode, free storage, audio route, model revisions and battery state. Repeat on a representative Android phone.

- Open a production HTTPS deployment in Safari and add it to Home Screen. Check the bottom safe area and large text settings in portrait and landscape.
- With cellular data available and Wi-Fi off, verify a fresh launch transfers no model weights. Install on Wi-Fi only after opting in. Cancel a pack, resume it, then delete it. Compare the app’s reported storage with browser storage and repeat after relaunch.
- Force-quit and relaunch in airplane mode. Verify the phrasebook and installed models in both language directions. Record cold initialization, turn latency, memory or process termination, and heat after 20 turns. Repeat using Low Power Mode.
- Use consenting native speakers for Albanian and English, including quiet voices, an Albanian dialect, traffic/vent noise, and alternating speakers. Test airport, hotel, luggage, waiting, payment, traffic, comfort, and safety scenarios. Record human-reviewed WER, language ID accuracy, and translation meaning.
- With the phone speaker and Bluetooth audio separately, verify translated audio never appears as a new speaker turn. Test when the Albanian system voice is absent and record the text fallback.
- Deny and then allow microphone access. During a session test Stop, End, incoming call or route change, switching apps, screen lock, and the 70-second inactivity timeout. Check that the system microphone indicator stops immediately and the session requires a fresh foreground start.
- Verify prices, numbers, house addresses, and emergency messages are withheld or handled by exact curated phrases. Confirm no audio, transcript, or inference network requests in Safari Web Inspector.
