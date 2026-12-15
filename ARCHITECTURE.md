# Architecture

TaxiDock is a strict TypeScript React PWA. Vite builds the bundles and Workbox precaches first-party files, including the worker and image assets. React Router keeps driver and passenger routes in URL fragments. Zustand holds UI preferences and persists them through IndexedDB. App updates precache new assets and clear outdated caches. Browser cache eviction remains possible.

## Client boundaries

- `src/core/phrases.ts` owns the offline phrase corpus. The independent phrase worker remains available when model storage, capture, or inference fails.
- `src/core/ai/` contains the experimental conversation pipeline. An AudioWorklet provides mono frames. Adaptive energy thresholds, pre-roll, trailing silence and a 12-second maximum segment bound each turn. The worker runs quantized Whisper and M2M100 with Transformers.js and ONNX Runtime Web. Production selects single-threaded WASM. The benchmark can select WebGPU explicitly.
- Audio packets move from the worklet into process memory and then to the inference worker. A turn disconnects the microphone, disables its tracks and ignores old worklet frames until inference and playback finish. An acoustic tail delay precedes the next turn. Stop, page hide, source interruption, inference failure, and inactivity abort the session.
- The pack installer streams revision-pinned static files into bounded Cache Storage chunks after a user action. Completed files have an installation marker, partial downloads can reuse completed files, and version changes use distinct caches. The runtime is same-origin and downloads on first model installation. The worker reads model and WASM bytes from the cache and cannot fetch model misses. No paid inference or audio transport is configured.
- `src/core/platform.ts` defines speech recognition, synthesis and native bridge contracts. The browser uses local recognition when it can verify an installed pack and uses local OS voices for playback. Native can supply iOS speech, BLE pairing and hardware events, vehicle adapters, taxi-mode triggers and authorized CarPlay integration through the bridge.
- `src/core/services.ts` defines command dispatch, the passenger transport and the six Radar source adapters. An authorized Radar implementation must return attributed observations and the provider’s freshness timestamp. Failures must keep freshness visible and must never generate forecasts from missing observations.
- `src/core/business.ts` defines contracts for verification, founder campaigns, referral review, reservations, feature rollout and rollback, feedback, aggregate analytics, and founder administration. No service implements these contracts yet.

## Passenger transport for a future Supabase deployment

The private schema in `supabase/migrations/` supplies tables for sessions, requests and usage counters. The public static build cannot access them. Keep the schema out of the exposed PostgREST schema list. Authenticated driver endpoints must check driver ownership before creating, reading or closing sessions.

Exchange a high-entropy invite via POST over HTTPS. Store its SHA-256 digest server-side, enforce a maximum two-hour lifetime and issue a scoped, short-lived passenger credential. Store and validate only bounded request fields. Reject writes after closure or expiry. Authorize any real-time channel to its specific driver and session. Redact credentials from logs.

An endpoint must implement quota accounting and request insertion in a single transaction. Use atomic updates to fixed windows per invite, authenticated driver, short-lived keyed network identifier and a global budget. Enforce body size, request count, connection limits, deadlines and expiry before enabling traffic. Start with explicit pilot quotas and return HTTP 429 when a window is exhausted. Remove expired requests and counter records with a scheduled maintenance operation or disable the transport if retention cannot be enforced. The migration supplies storage for this design. Endpoint enforcement, cleanup and real-time subscriptions are pending.
