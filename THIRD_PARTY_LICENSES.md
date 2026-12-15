# Third-party licenses

| Component | Upstream license |
| --- | --- |
| React, React DOM, React Router, Zustand, Framer Motion, QRCode | MIT |
| Lucide React | ISC and MIT notices distributed with the package |
| Vite, React Vite plugin, Tailwind CSS, Vitest, vite-plugin-pwa | MIT |
| Workbox, TypeScript, Playwright | Apache-2.0 |
| Transformers.js 3.8.1 | Apache-2.0 |
| Microsoft ONNX Runtime | MIT |

Dependency versions and transitive packages are in `package-lock.json`. npm packages carry their upstream licenses. Vite retains emitted JavaScript legal comments. Review transitive notices and include any required attribution when packaging a commercial distribution. The project relies on system typography and includes no redistributed model weights, hosted fonts, data-provider content or map assets. The hero is an original generated illustration for this project. The phrase corpus was authored for TaxiDock.

Optional downloads come directly from the listed model repositories. The model revisions and exact download sizes are tracked in `src/core/ai/model-packs.json`.

| Model | License and source |
| --- | --- |
| Whisper Small | The ONNX export and Hugging Face upstream checkpoint list Apache-2.0. OpenAI's original code and weights are released under MIT. [Export](https://huggingface.co/Xenova/whisper-small) · [Hugging Face checkpoint](https://huggingface.co/openai/whisper-small) · [Original release](https://github.com/openai/whisper#license) |
| Whisper Tiny, benchmark only | Community ONNX conversion of OpenAI's multilingual Whisper Tiny. The upstream original release is MIT and the Hugging Face checkpoint lists Apache-2.0. [Export](https://huggingface.co/onnx-community/whisper-tiny) · [Upstream checkpoint](https://huggingface.co/openai/whisper-tiny) |
| M2M100 418M | MIT upstream weights. Xenova documents the ONNX conversion and points to the Meta model. [Export](https://huggingface.co/Xenova/m2m100_418M) · [Upstream license and language list](https://huggingface.co/facebook/m2m100_418M) |

The synthetic fixture generators use eSpeak NG and optional native Piper in the local benchmark environment. Their test engines and voices are outside the TaxiDock distribution. The pinned Piper Edon voice card identifies its speech dataset and base voice as CC0. [Edon model card](https://huggingface.co/rhasspy/piper-voices/blob/58a8b9408e89ae616f72cdef2df05ebce43aa58d/sq/sq_AL/edon/medium/MODEL_CARD)
