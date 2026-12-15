# Privacy design

| Data | Location and lifetime |
| --- | --- |
| Driver name, theme, selected languages, driving mode and QR preference | IndexedDB until reset or site storage deletion |
| Microphone consent | In memory for this app visit. Browser site permission is managed separately |
| Audio | Foreground, explicitly started on-device browser session. TaxiDock saves no audio |
| Conversation and command text | In memory in the active tool. Removed on exit or navigation |
| QR invite | Cryptographically generated in browser memory. Removed by clearing or rotating the code or leaving the app visit |
| Passenger form input | Browser form state on the preview page. TaxiDock makes no submissions |
| Static shell and phrase packs | Service worker cache for offline availability |
| Optional AI model files | Separate versioned Cache Storage entries until removed, evicted, or cleared in browser settings |

Hands-free capture stops on explicit stop, interruption, inactivity, permission or inference error, navigation, and page hide. It pauses during processing and playback. Audio and transcripts stay in memory. Speaker playback uses installed voices marked local by the browser. The separate phrase dictation and Copilot controls use the browser’s explicitly on-device recognition when available.

The model installer makes read-only requests for pinned public model files solely when a download is started. It sends neither audio nor conversation text. Profile’s deletion action clears preferences and downloaded model packs. Static offline assets remain cached, and browser permissions can be managed in site settings.

Future passenger endpoints must accept minimal ride requests, avoid asking for identity and contact details, redact tokens and request contents from telemetry, and enforce a short retention window. A preview QR does not establish a connection. Clearing a preview QR removes it from the driver UI, and previously copied links can still open the blank preview.
