# Chrome Web Store Listing — PACify

> Reference copy, permissions justifications, and asset checklist for Chrome Web Store submissions.

---

## Extension Title (75 chars max)

```
PACify — Proxy & PAC Script Manager
```

*(35 characters)*

---

## Short Description (132 chars max)

```
Manage HTTP/HTTPS/SOCKS proxies, PAC scripts & Auto-Proxy URL routing with Quick Switch and SwitchyOmega/FoxyProxy import.
```

*(122 characters)*

---

## Detailed Description

```
PACify is a fast, modern, open-source proxy manager for Chrome built on Manifest V3. Create, organize, and switch between manual proxies, PAC scripts, and automatic URL-based routing rules with zero telemetry.

KEY FEATURES

• All Chrome Proxy Modes
  Configure Manual (HTTP, HTTPS, QUIC, SOCKS4, SOCKS5 — shared or per-protocol with bypass lists), PAC Script (inline or auto-refreshing remote URL), Auto-Proxy (URL-based routing), WPAD Auto-Detect, System, and Direct modes.

• Auto-Proxy URL Routing & Rule Subscriptions
  Route specific domains, wildcards, regular expressions, or IP/CIDR ranges through different proxies or direct connections. Subscribe to remote rule lists (AutoProxy/GFWList, ABP, domain lists, Surge, Clash) with scheduled background updates and a built-in URL pattern tester.

• Built-in PAC Script Editor
  Powered by CodeMirror 6 with JavaScript syntax highlighting, PAC function autocompletion (FindProxyForURL, isInNet, shExpMatch, dnsResolve, etc.), built-in templates, and dark/light theme support.

• Instant Popup & One-Click Quick Switch
  Switch active proxies directly from the toolbar popup, or enable Quick Switch mode to cycle through your favorite proxies with a single toolbar click and customizable color-coded badges.

• Easy Migration (Import & Export)
  Import configurations from Proxy SwitchyOmega / ZeroOmega (.bak), FoxyProxy (.json), raw .pac files/URLs, PACify backups, or detect your current browser proxy. Export back to PACify, SwitchyOmega, or FoxyProxy format at any time.

• Encrypted Local Proxy Credentials
  Proxy usernames and passwords stay on your device encrypted in local storage and are never synced to Chrome Sync. Optional authentication permissions are requested only if you configure proxy credentials.

• 12 Languages & Accessible Design
  Full UI localization across 12 languages, keyboard navigation, WCAG-compliant contrast, and automatic system light/dark themes.

PRIVACY & SECURITY

• Zero analytics, telemetry, or tracking.
• Configurations stay in your browser's built-in Chrome storage (optional Chrome Sync for non-sensitive settings; local-only encrypted storage for credentials).
• Network requests are made only when fetching a remote PAC URL or rule subscription you explicitly configure.
• Open source under the MIT License.
```

---

## Category & Languages

- **Category:** Productivity / Developer Tools
- **Languages (12):** English (`en`), Bengali (`bn`), German (`de`), Spanish (`es`), French (`fr`), Hindi (`hi`), Japanese (`ja`), Korean (`ko`), Portuguese (`pt`), Romanian (`ro`), Russian (`ru`), Chinese (`zh`)

---

## Privacy Practices & Permissions Justification

**Single Purpose:** Manage Chrome proxy configurations, PAC scripts, and URL-based proxy routing rules.

| Permission | Justification |
| --- | --- |
| `proxy` | Required to apply, inspect, and clear Chrome's proxy settings for the user's selected configuration. |
| `storage` | Required to store proxy configurations, preferences, cached PAC/subscription rules, and local encrypted credentials. |
| `tabs` | Required to reload the active `http(s)` tab when the user enables "Auto-reload on proxy switch" and to open the options page. |
| `notifications` | Used to show optional desktop notifications for proxy switches and errors (user-toggleable in Settings). |
| `alarms` | Required for scheduled background refresh of user-configured remote PAC URLs and Auto-Proxy rule subscriptions. |
| `host_permissions: <all_urls>` | Required to fetch user-configured remote PAC script URLs and rule-list subscriptions from arbitrary hosts without CORS restrictions. |
| `optional_permissions: webRequest`, `webRequestAuthProvider` | Requested in context only when a user saves proxy credentials, enabling automatic supply of stored credentials to proxy auth challenges (`onAuthRequired`). |

**Data Usage Statement:**

```
PACify does not collect, sell, or transmit personal data or browsing history.
All configurations are stored in Chrome's built-in storage APIs. Proxy credentials are encrypted and kept strictly in local storage (never synced).
```

---

## Store Assets

All Chrome Web Store visual assets live under `store-listing/assets/` and are generated reproducibly from the built extension (`dist/`) plus backdrops under `store-listing/source/bg/` using headless Chrome CDP, ImageMagick, and `ffmpeg`:

```bash
bun run store:assets       # build dist/ + capture raw shots + compose PNG24 assets + build promo MP4
bun run store:screenshots  # capture 2x DPR raw UI shots to store-listing/source/raw/ (gitignored)
bun run store:compose      # compose 24-bit no-alpha PNGs under store-listing/assets/{screenshots,promo}/
bun run store:video        # record live UI interactions & compose 1080p promo MP4
```

- **Screenshots (`1280×800` PNG24, no alpha):**
  1. `store-listing/assets/screenshots/01-popup.png` — Toolbar popup switcher (light mode) with active status and Quick Switch rows
  2. `store-listing/assets/screenshots/02-autoproxy.png` — Dark-mode Auto-Proxy rule editor showing domain routing rules & pattern tester
  3. `store-listing/assets/screenshots/03-pac-editor.png` — Built-in CodeMirror 6 PAC script editor with syntax highlighting & live validation
  4. `store-listing/assets/screenshots/04-dark-popup.png` — Dark-mode popup switcher highlighting encrypted local credentials
  5. `store-listing/assets/screenshots/05-dashboard.png` — Options dashboard showcasing Quick Switch & SwitchyOmega / FoxyProxy migration
- **Promotional Tiles (PNG24, no alpha):**
  - Small promo tile (`440×280`): `store-listing/assets/promo/small-tile-440x280.png`
  - Marquee promo tile (`1400×560`): `store-listing/assets/promo/marquee-1400x560.png`
- **Promo Video (`1920×1080`, 30 fps, H.264, silent):**
  - `store-listing/assets/video/pacify-promo.mp4`

## Support & Links

- **Homepage / Source:** https://github.com/navbytes/pacify
- **Support / Issues:** https://github.com/navbytes/pacify/issues
- **Privacy Policy:** https://github.com/navbytes/pacify/blob/main/PRIVACY_POLICY.md
