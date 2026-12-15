# TaxiDock

**Zero Touch. Full Control.** TaxiDock is a mobile-first driver command center for an Albania pilot. It includes seven offline phrase packs, Passenger Connect QR previews, a foreground Voice Copilot, and Radar source diagnostics.

## Run locally

Install Node.js 22.12 or newer.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`. Windows commands use `npm.cmd`. On macOS and Linux, use `npm` and `npx`.

## Build and verify

```powershell
npm.cmd run build
npm.cmd run preview
npm.cmd test
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Playwright can use installed Microsoft Edge when `TAXIDOCK_TEST_BROWSER` is set to `msedge`. The suite starts its own production preview on port 4173. The production build registers the service worker. The development server skips it so it cannot cache stale development assets.

## Install on a phone

Serve `dist/` at the root of an HTTPS origin. On iPhone, use Safari’s Share menu and choose Add to Home Screen. On Android, choose Install app or Add to Home screen in a supported browser. Open the app online once before relying on offline navigation. A QR generated on localhost uses the local origin, which generally cannot be reached from a passenger’s phone. [MDN PWA installation guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)

## Pilot capabilities

- The offline phrasebook includes 13 manually authored taxi phrases across eight categories and seven languages. A native-speaker review is pending.
- The experimental Local AI Language Assistant supports Albanian–English typed translation and parked, turn-based conversation. Open Language, install the optional packs over Wi-Fi, then start a conversation. Speech, playback, and storage depend on the device. See [benchmark results and the physical iPhone checklist](LOCAL_AI_BENCHMARK.md).
- Text copilot commands and QR generation work locally. Passenger messaging and Radar feeds require backend or provider configuration.
- No environment variables or accounts are needed for the local build. See [architecture](ARCHITECTURE.md), [privacy design](PRIVACY_DESIGN.md), [cost policy](COST_POLICY.md), [roadmap](ROADMAP.md), and [licenses](THIRD_PARTY_LICENSES.md).
