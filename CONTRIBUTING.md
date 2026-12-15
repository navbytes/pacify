# Contributing to PACify

Thank you for contributing to PACify! Please review these guidelines before opening a pull request.

## Prerequisites

- **Bun**: Match `.bun-version` (recommended) or latest Bun 1.2+
- **Git**: Latest version
- **Chrome / Chromium**: For running Playwright E2E, incognito, and popup performance tests

## Setup & Commands

```bash
git clone https://github.com/YOUR_USERNAME/pacify.git
cd pacify
bun install

# Quality checks (run before committing)
bun run test            # Bun unit tests
bun run check           # svelte-check (TypeScript + Svelte)
bun run check:ci        # Biome lint + format check (a11y rules enabled)
bun run build           # Production build -> dist/

# Real-browser checks (requires dist/)
bun run test:e2e
bun run test:e2e:incognito
```

> Use `bun run test` rather than bare `bun test` so Playwright `tests/e2e/*.spec.ts` files are excluded from the Bun test runner.

## Branch & Commit Conventions

We use [Conventional Commits](https://www.conventionalcommits.org/) because `release-please` generates releases and `CHANGELOG.md` entries directly from squash-merged PR titles:

- `feat:` — New user-facing feature
- `fix:` — Bug fix
- `perf:` — Performance improvement
- `refactor:` — Code restructuring without behavior change
- `test:` — Test additions or updates
- `docs:` — Documentation updates
- `chore:` — Tooling, CI, or maintenance tasks

Husky runs `bun run lint-staged` on pre-commit using Biome.

## Project Structure

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full architecture overview:

```text
pacify/
├── src/
│   ├── background/   # MV3 service worker (background.ts + worker.ts)
│   ├── popup/        # Deferred toolbar popup (popup.html, boot.ts, Popup.svelte)
│   ├── options/      # Full options dashboard (Options.svelte + tabs)
│   ├── privacy/      # In-extension privacy policy page
│   ├── components/   # Reusable Svelte 5 components, modals, AutoProxy editor
│   ├── services/     # StorageService, CredentialService, SettingsWriter, import/export
│   ├── stores/       # settingsStore, themeStore, toastStore
│   ├── interfaces/   # TypeScript interfaces
│   └── utils/        # Helpers (mountApp, proxyAuth, authPermissions, errorHandling)
├── scripts/          # Real-Chrome CDP perf & incognito E2E harnesses
├── tests/            # Bun test setup & Playwright E2E specs
└── _locales/         # 12 localized message catalogs
```

## Code Standards

- **TypeScript**: Strict mode, zero `svelte-check` errors; use `import type` for type-only imports and avoid `any`.
- **Svelte 5**: Use runes (`$state`, `$derived`, `$props`, `$effect`) and typed `Props` interfaces.
- **Accessibility**: Keep Biome's a11y rules passing (fix semantics rather than disabling rules globally) and verify Playwright's `accessibility.spec.ts` passes.
- **Internationalization**: If you add or rename an i18n key in `_locales/en/messages.json`, update all 12 locales so `src/services/i18n/__tests__/localeParity.test.ts` stays green.
- **Tests**: Add unit tests (`src/**/__tests__/*.test.ts`) for new logic and E2E tests for user-facing workflows.

## Pull Request Checklist

- [ ] `bun run test` passes
- [ ] `bun run check` passes (0 errors)
- [ ] `bun run check:ci` passes (0 errors, 0 warnings)
- [ ] `bun run build` succeeds cleanly
- [ ] PR title follows Conventional Commits
- [ ] Relevant docs updated ([ARCHITECTURE.md](ARCHITECTURE.md), [README.md](README.md), etc.)

## Resources

- [ARCHITECTURE.md](ARCHITECTURE.md)
- [DEVELOPMENT.md](DEVELOPMENT.md)
- [PRIVACY_POLICY.md](PRIVACY_POLICY.md)
- [STORE_LISTING.md](STORE_LISTING.md)
- [.github/workflows/README.md](.github/workflows/README.md)
