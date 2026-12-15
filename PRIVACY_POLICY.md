# Privacy Policy for PACify — Proxy & PAC Script Manager

**Effective Date:** December 15, 2026

## Introduction

Your privacy is important to us. This Privacy Policy explains how PACify handles your data when you use the Chrome extension.

## No Data Collection or Tracking

PACify does **not** collect, store, sell, or transmit personal data, browsing history, or usage analytics to our servers or any third party. The extension contains no telemetry, tracking pixels, or third-party analytics SDKs.

## How Data Is Stored

PACify uses Chrome's built-in storage APIs only:

- **Chrome Sync Storage (`chrome.storage.sync`)**: Non-sensitive proxy configurations (names, modes, hosts/ports, bypass lists, Auto-Proxy routing rules, and preferences) are stored in Chrome Sync Storage so your setup syncs across Chrome profiles when you are signed into Chrome. Sync transport is managed entirely by Google Chrome.
- **Chrome Local Storage (`chrome.storage.local`)**: Large PAC scripts, cached subscription rule lists, local diagnostic logs, theme preference, and **proxy credentials** are stored strictly on your local device.
- **Proxy Credentials**: Any proxy usernames and passwords (for manual proxy servers or Auto-Proxy inline proxies) are stripped before syncing, encrypted at rest using Web Crypto AES-GCM, and stored only in `chrome.storage.local` — they are never uploaded to Chrome Sync.
- **Incognito Mode**: PACify runs in Chrome's `spanning` incognito mode when you enable "Allow in Incognito" in `chrome://extensions`. PACify never reads or persists URLs visited in incognito (or regular) tabs into extension storage.

## Network Requests

PACify operates offline by default and makes outbound network requests **only** when you explicitly configure:

- A remote **PAC script URL** (fetched on demand or on the refresh schedule you configure)
- A remote **Auto-Proxy rule subscription URL** (fetched on demand or on the refresh schedule you configure)

These requests go directly from your browser to the URL you entered and never pass through any server operated by PACify.

## Permissions Used

| Permission | Purpose |
| --- | --- |
| `proxy` | Configure, inspect, and clear Chrome's active proxy settings |
| `storage` | Persist proxy configurations, preferences, cached rule lists, and local encrypted credentials |
| `tabs` | Optionally reload the active `http(s)` tab after switching proxies and open the options page |
| `notifications` | Display optional desktop notifications (can be disabled in Settings) |
| `alarms` | Run scheduled background refreshes for remote PAC URLs and rule subscriptions |
| `host_permissions` (`<all_urls>`) | Fetch user-configured remote PAC scripts and subscription lists without CORS failures |
| `webRequest` & `webRequestAuthProvider` *(optional)* | Requested only if you configure proxy credentials, to respond to proxy authentication challenges automatically |

## Your Control Over Your Data

You retain full control over all data stored by PACify:

- Edit, delete, back up, or export your configurations at any time from the Options page.
- Deleting a proxy configuration removes its associated local scripts, cached subscription rules, mirrored rules, and stored credentials.
- Uninstalling the extension removes all local extension storage.

## Contact

If you have questions or concerns about this Privacy Policy, please open an issue at:
https://github.com/navbytes/pacify/issues

## Changes to This Policy

We may update this Privacy Policy as PACify evolves. Material changes will be reflected in the updated effective date and noted in the extension's changelog.
