# PACify Architecture

PACify is a Chrome Manifest V3 proxy management extension supporting Manual (fixed-server), PAC Script, Auto-Proxy (URL-pattern routing & remote rule subscriptions), WPAD auto-detect, System, and Direct modes.

## 1. Technology Stack

| Layer | Technology |
| --- | --- |
| UI Framework | Svelte 5 (runes: `$state`, `$derived`, `$props`) |
| Language | TypeScript 6 (strict mode, checked with `svelte-check`) |
| Styling | Tailwind CSS 4 + `tailwind-variants` + `tailwind-merge` |
| Bundler | Vite 8 (Rolldown) with native entry-graph code splitting |
| PAC Editor | CodeMirror 6 (lazy-loaded via dynamic `import()`) |
| Icons | `lucide-svelte` (direct per-icon imports) |
| Runtime & Package Manager | Bun |
| Linting & Formatting | Biome (`biome ci ./src`) |
| Testing | Bun Test (unit), Playwright (E2E + axe-core), Chrome CDP scripts (incognito & toolbar popup perf) |

## 2. Entry Points & Directory Layout

```text
pacify/
├── manifest.json                 # MV3 manifest ("incognito": "spanning", optional webRequest auth)
├── _locales/                     # 12 locales kept in strict key/placeholder parity
├── src/
│   ├── background/
│   │   ├── background.ts         # Thin MV3 SW entry: synchronous listener registration + onWake()
│   │   └── worker.ts             # Testable service-worker controller (alarms, badge queue, auth, messaging)
│   ├── popup/
│   │   ├── popup.html            # Minimal shell with inline 384px/theme placeholder CSS
│   │   ├── boot.ts               # Defers ./popup import past window.load for instant bubble open
│   │   ├── popup.ts              # Imports app.css and mounts Popup.svelte
│   │   └── Popup.svelte          # Radiogroup proxy switcher, loading skeleton, control-level banner
│   ├── options/
│   │   ├── options.html / .ts    # Full management dashboard entry
│   │   ├── Options.svelte        # Tabbed shell (Proxy Configs, Settings, Diagnostics)
│   │   ├── ProxyConfigsTab.svelte
│   │   ├── SettingsTab.svelte
│   │   └── DiagnosticsTab.svelte
│   ├── privacy/                  # In-extension Privacy Policy view
│   ├── components/               # Reusable UI primitives, modals, AutoProxy editor, DragDrop
│   ├── services/
│   │   ├── StorageService.ts     # Hybrid sync/local chunked storage + retries + credential isolation
│   │   ├── CredentialService.ts  # Local-only AES-GCM encrypted credential store
│   │   ├── SettingsWriter.ts     # High-level settings mutations, backup/restore
│   │   ├── PACScriptGenerator.ts # Compiles Auto-Proxy rules & subscriptions into PAC JS
│   │   ├── SubscriptionParser.ts # Fetches & parses ABP/domain/Surge/Clash rule lists
│   │   ├── DiagnosticsService.ts # Local diagnostic event log
│   │   ├── CodeMirrorService.ts  # Dynamic loader for CodeMirror 6 PAC editor
│   │   ├── chrome/ChromeService.ts
│   │   ├── import/               # SwitchyOmega, FoxyProxy, PACify, raw PAC, current-proxy detection
│   │   └── export/               # PACify JSON, SwitchyOmega .bak, FoxyProxy JSON
│   ├── stores/                   # settingsStore, themeStore, toastStore
│   ├── interfaces/               # AppSettings, ProxyConfig, AutoProxyConfig, ChromeProxyConfig, messages
│   └── utils/                    # mountApp, proxyAuth, authPermissions, chrome, errorHandling, userAgent
├── scripts/
│   ├── perf-popup-open.mjs       # Real toolbar-click latency harness (CDP Extensions.triggerAction)
│   └── e2e-incognito.mjs         # Headless Chrome CDP incognito & storage-isolation E2E
└── tests/
    ├── setup.ts                  # Global Chrome API mock preloaded by bunfig.toml
    └── e2e/                      # Playwright extension, traffic-routing, and axe-core a11y specs
```

## 3. MV3 Service Worker Lifecycle

MV3 service workers terminate after ~30 seconds of inactivity and wake on demand for Chrome events. PACify enforces a strict separation between **listener registration**, **routine wake**, and **browser startup**:

```mermaid
flowchart TD
    Wake["SW Evaluation"] --> Reg["registerListeners() — synchronous top-level"]
    Wake --> Sync["onWake() — read-only state sync"]
    Sync --> QA["Sync quick-action popup"]
    Sync --> Badge["Single-flight coalesced badge sync"]
    Sync --> Alarms["Reconcile missing/changed alarms (preserve timers)"]

    Startup["chrome.runtime.onStartup"] --> StartupHandler["handleBrowserStartup()"]
    StartupHandler -->|"disableProxyOnStartup = true"| Clear["Clear proxy (autoReload: false) + reset active flags"]
    StartupHandler -->|"disableProxyOnStartup = false"| Restore["Apply active proxy (autoReload: false) + sync badge"]

    ExtChange["chrome.proxy.settings.onChange / chrome.storage.onChanged"] --> Inv["Invalidate StorageService cache + enqueue badge sync"]
```

- **Badge serialization**: Every badge write flows through a single-flight coalesced queue so rapid proxy/storage changes cannot land out of order. Active `direct`-mode profiles retain their custom badge label/color, and the Quick Switch empty-rotation `'!'` warning is preserved across subsequent proxy change events until resolved.
- **Proxy authentication**: `chrome.webRequest.onAuthRequired`, `onCompleted`, and `onErrorOccurred` are registered synchronously when the optional `webRequest` + `webRequestAuthProvider` permissions are granted (and dynamically attached/detached via `chrome.permissions.onAdded`/`onRemoved`). Per-request auth attempts are pruned on completion/error and bounded by TTL to avoid memory leaks or auth loops.
- **Tab reloads**: `ChromeService.reloadActiveTab()` only reloads `http://` and `https://` tabs, skipping internal pages (`chrome://`, `chrome-extension://`, `about:`, etc.).

## 4. Popup Open Performance

Chrome hides the extension popup bubble—and throttles its renderer—until `window.load` fires:

1. `src/popup/popup.html` contains only a tiny inline `<style>` setting the final popup width (`384px`) and light/dark `prefers-color-scheme` background plus `<script type="module" src="./boot.ts">`.
2. `build.modulePreload: { polyfill: false }` prevents extra modulepreload fetches before `load`.
3. `boot.ts` waits for `load` and dynamically imports `./popup`, which loads `app.css` and mounts `Popup.svelte` at foreground priority.
4. `mountApp()` applies the OS theme synchronously and reconciles stored theme preferences asynchronously without blocking initial mount.
5. `Popup.svelte` calls `settingsStore.initForPopup()`, skipping legacy storage migration and PBKDF2 credential decryption, while rendering a loading skeleton until settings arrive (preventing an `EmptyState` flash).
6. Rolldown splits by entry graph so Options-only code (`ImportService`, `ExportService`, `DiagnosticsService`, editor modals, CodeMirror 6) is never downloaded or parsed by the popup.

Real toolbar open latency is measured via `bun run perf:popup` (`scripts/perf-popup-open.mjs`), which invokes `Extensions.triggerAction` over CDP.

## 5. Hybrid Storage & Credential Isolation

PACify stores user configuration across `chrome.storage.sync` and `chrome.storage.local`:

- **Base settings (`chrome.storage.sync`)**: Stored under `settings` with `settings_meta: { chunks: 0 }` when under Chrome's 8 KB per-item cap, or split across `settings_0..N` chunks (UTF-16 surrogate-safe, Chrome byte-cost aware) in a single atomic `set()` call. If total size approaches sync's 100 KB quota, large Auto-Proxy rule lists spill to local storage (`auto_rules_<id>`) with `rulesLocal: true`.
- **Large offloaded assets (`chrome.storage.local`)**: Large PAC scripts (`script_<id>`), subscription rule caches (`sub_rules_<id>`), and mirrored Auto-Proxy rules (`auto_rules_<id>`).
- **Credentials (`chrome.storage.local`, encrypted)**: `StorageService` strips `username` and `password` from all manual server slots **and** all Auto-Proxy inline proxies (`rules[*].inlineProxy`, `subscriptions[*].inlineProxy`, `fallbackInlineProxy`) before writing to sync or local rule mirrors. Credentials are encrypted with AES-GCM via `CredentialService` and stored locally under `pacify_credentials`.
- **Resilience & cleanup**: Storage API calls retry transient MV3 rejections (`[50, 200, 500]`ms backoff, skipping quota errors), reads defensively normalize shapes, and deleting a config cleans up `script_<id>`, `sub_rules_<id>`, `auto_rules_<id>`, and stored credentials.

## 6. Incognito Mode

`manifest.json` declares `"incognito": "spanning"`. When the user grants "Allow in Incognito", the single background service worker manages Chrome proxy settings across regular and incognito windows without writing any tab URLs or browsing data to extension storage. Verified by `bun run test:e2e:incognito` (`scripts/e2e-incognito.mjs`).
