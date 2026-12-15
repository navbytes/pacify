# Development Guide

Complete guide for developing and testing PACify. See [ARCHITECTURE.md](ARCHITECTURE.md) for system design details.

## Development Setup

```bash
git clone https://github.com/navbytes/pacify.git
cd pacify
bun install
bun run build
```

### Loading the Extension in Chrome

1. Run `bun run build` (outputs to `dist/`).
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` directory.

For auto-rebuild during development:

```bash
bun run dev:extension
```

Reload the extension in `chrome://extensions/` after rebuilding.

## Testing & Verification

### Unit Tests (Bun Test)

Always run unit tests via `bun run test` (the script uses an explicit glob so Bun does not execute Playwright `tests/e2e/*.spec.ts` files):

```bash
bun run test           # Single run with coverage
bun run test:watch     # Watch mode
bun run test:coverage  # Coverage report
```

### E2E & Performance Tests (Playwright + Chrome CDP)

Build `dist/` first (`bun run build`), then run:

```bash
bun run test:e2e            # Full Playwright E2E suite (smoke, flows, traffic routing, axe-core a11y)
bun run test:e2e:smoke      # Fast smoke check
bun run test:e2e:incognito  # Real-Chrome incognito spanning & storage-isolation verification
bun run perf:popup          # Real toolbar-click popup open latency benchmark (CDP Extensions.triggerAction)
```

On headless Linux servers without a display, wrap `perf:popup` with `xvfb-run -a`:

```bash
xvfb-run -a bun run perf:popup --scenario warm --trials 4
```

### Lint, Format & Typecheck

```bash
bun run check            # TypeScript + Svelte diagnostics (svelte-check)
bun run check:ci         # Biome CI lint + format check (matches GitHub Actions)
bun run check:biome:fix  # Auto-fix Biome lint/format issues
```

## Architecture & Coding Patterns

- **Svelte 5 Runes**: Use `$state`, `$derived`, `$effect`, and typed `$props()`.
- **Styling**: Tailwind CSS 4 (`src/app.css`) with `tailwind-variants` (`src/utils/classPatterns.ts`) and `cn()` (`src/utils/cn.ts`).
- **Icons**: Import `lucide-svelte` icons directly (e.g. `import Plus from 'lucide-svelte/icons/plus'`) in entry points like `Popup.svelte` so Vite/Rolldown keeps bundles minimal.
- **MV3 Service Worker**: Keep all Chrome event listener registrations synchronous in `src/background/background.ts` → `src/background/worker.ts`. Never apply `disableProxyOnStartup` or reload tabs on routine SW wakes.
- **Storage & Credentials**: Route all persistence through `StorageService` (retries transient MV3 errors, chunks large sync payloads, strips/encrypts credentials locally via `CredentialService`, and cleans up orphaned local keys on delete).

## Debugging

- **Popup / Options UI**: Right-click inside the popup or options page → **Inspect**.
- **Service Worker**: Open `chrome://extensions/` → locate PACify → click **service worker** under **Inspect views**.
- **Popup Open Latency**: Run `bun run perf:popup --scenario many --trials 4` to profile real toolbar opens with 30 proxies and 200 Auto-Proxy rules.

## Additional Resources

- [ARCHITECTURE.md](ARCHITECTURE.md)
- [CONTRIBUTING.md](CONTRIBUTING.md)
- [STORE_LISTING.md](STORE_LISTING.md)
- [.github/workflows/README.md](.github/workflows/README.md)
