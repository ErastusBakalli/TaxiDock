# TaxiDock repository guide

- Use Node 22.12 or newer and the checked-in npm lockfile. On Windows, use `npm.cmd` so local PowerShell execution policy does not affect the scripts.
- Keep the app local-first. Preserve the foreground-only audio lifecycle and never use network speech as a fallback.
- Leave unconfigured integrations unavailable. Require authorized data access, approved license terms, and a hard spend limit before connecting any provider.
- Keep database credentials server-side. Treat the Supabase migration as a private schema foundation until an authenticated, rate-limited transport is implemented and tested.
- Run `npm.cmd run build`, `npm.cmd test` and `npm.cmd run test:e2e` after changing product behavior. The Playwright suite uses the production preview to exercise offline service worker behavior.
