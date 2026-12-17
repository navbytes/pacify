# PACify — Agent Instructions

PACify is a Chrome Manifest V3 proxy management extension built with **Svelte 5 (runes)**, **TypeScript 6**, **Tailwind CSS 4**, **Vite 8 (Rolldown)**, **CodeMirror 6**, **Bun**, **Biome**, and **Playwright**.

> `CLAUDE.md` is a symlink to this file; edit `AGENTS.md` only.

## Toolchain & Commands

Use **Bun** for package management, unit tests, and running scripts:

- Install dependencies: `bun install` (frozen lockfile in CI: `bun install --frozen-lockfile`)
- Build production extension (`dist/`): `bun run build`
- Dev watch build (`dev/`): `bun run dev:extension`
- Type check (`svelte-check`): `bun run check`
- Lint & format (Biome): `bun run check:ci` / `bun run check:biome:fix`
- Unit tests (Bun test runner, explicit glob to exclude Playwright specs): `bun run test`
- Unit tests with coverage: `bun run test:coverage`
- Playwright E2E suite (requires built `dist/`): `bun run test:e2e` (or `bun run test:e2e:ci`)
- Real-Chrome incognito E2E: `bun run test:e2e:incognito`
- Real toolbar-click popup latency benchmark: `bun run perf:popup` (under `xvfb-run -a` on headless Linux)

Note: Do **not** run bare `bun test` without arguments — Bun's default discovery picks up Playwright `tests/e2e/*.spec.ts` files. Always run `bun run test`.

## Architecture & Invariants

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full design. Key invariants to preserve:

1. **MV3 Service Worker (`src/background/background.ts`, `src/background/worker.ts`)**:
   - Register all Chrome event listeners (`onMessage`, `onClicked`, `onStartup`, `onInstalled`, `onAlarm`, `proxy.settings.onChange`, `storage.onChanged`, `webRequest.onAuthRequired`, `permissions.onAdded`/`onRemoved`) synchronously at top-level before any `await`.
   - Routine SW wakes (`onWake()`) must **never** apply `disableProxyOnStartup`, mutate Chrome's persisted proxy settings, reload tabs, or reset existing alarm timers. Only `chrome.runtime.onStartup` applies `disableProxyOnStartup`.
   - All toolbar badge writes go through the single-flight coalesced badge queue. Preserve active `direct`-mode profile badges and the Quick Switch `'!'` warning badge.
   - `ChromeService.reloadActiveTab()` must skip non-`http(s)://` pages (`chrome://`, `chrome-extension://`, `about:`, etc.).
2. **Popup open latency (`src/popup/popup.html`, `src/popup/boot.ts`, `src/popup/Popup.svelte`)**:
   - Keep `popup.html` free of blocking stylesheets or heavy bundles; inline the final width (`384px`) and light/dark canvas, and defer `./popup` past `window.load` via `boot.ts`.
   - Never block `mountApp()` on awaiting storage I/O.
   - Use `settingsStore.initForPopup()` (`skipCredentials: true`) in `Popup.svelte` so popup open avoids storage migration and PBKDF2 decryption; saves from popup pass `{ preserveCredentials: true }` so encrypted credentials are never clobbered.
   - Keep Options-only services/modals/CodeMirror out of popup chunks (do not re-introduce monolithic `manualChunks` in `vite.config.ts`).
3. **Storage & credentials (`src/services/StorageService.ts`, `src/services/CredentialService.ts`)**:
   - All proxy credentials (manual servers **and** Auto-Proxy rule/subscription/fallback inline proxies) are stripped before writing to `chrome.storage.sync` or local rule mirrors, and stored encrypted in `chrome.storage.local` via `CredentialService`.
   - Wrap Chrome storage API calls with `withStorageRetry` (`[50, 200, 500]`ms backoff, never retrying quota errors).
   - Deleting a proxy config must await persistence before sending `CLEAR_PROXY` and clean up `script_<id>`, `sub_rules_<id>`, `auto_rules_<id>`, and encrypted credentials via `StorageService.cleanupConfigData(id)`.
4. **Incognito & i18n**:
   - `manifest.json` explicitly declares `"incognito": "spanning"`. Never persist tab URLs or browsing history to extension storage.
   - All 12 locales under `_locales/` must stay in exact key & placeholder parity (`src/services/i18n/__tests__/localeParity.test.ts` enforces this).
5. **UI & Accessibility**:
   - Use Svelte 5 runes (`$state`, `$derived`, `$props`), Tailwind CSS 4, and `tailwind-variants`.
   - Keep Biome's recommended accessibility rules enabled — fix semantics rather than disabling rules globally.

## Releases & CI

- Follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `perf:`, `refactor:`, `chore:`, `docs:`).
- Releases are managed via `release-please` (which updates `package.json`, `manifest.json`, and `CHANGELOG.md`) → `release.yml` builds, tags GitHub Releases, and automatically dispatches `publish-cws.yml` (`publish=true`) on newly created releases (also runnable manually via `workflow_dispatch`) behind the `chrome-web-store` GitHub environment using direct RS256 JWT minting against CWS API v2.
- Always run `bun run test`, `bun run check`, `bun run check:ci`, and `bun run build` before committing.
