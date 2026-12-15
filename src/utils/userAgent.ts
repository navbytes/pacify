/**
 * Build a non-browser User-Agent string derived from the extension manifest
 * version. Used by background PAC and subscription fetches so bot-protection
 * systems (e.g. Anubis) don't challenge requests with "Mozilla" in the UA.
 */
export function getUserAgent(): string {
  try {
    const version = chrome?.runtime?.getManifest?.()?.version
    if (version) return `PACify/${version}`
  } catch {
    // Fallback when chrome.runtime.getManifest is unavailable (e.g. tests)
  }
  return 'PACify'
}
