import type { AppSettings, ProxyConfig, ProxyServer } from '@/interfaces'

function collectRulesServers(config: ProxyConfig | undefined): (ProxyServer | undefined)[] {
  if (!config?.rules) return []
  return [
    config.rules.singleProxy,
    config.rules.proxyForHttp,
    config.rules.proxyForHttps,
    config.rules.proxyForFtp,
    config.rules.fallbackProxy,
  ]
}

/**
 * Pick the proxy credentials to answer a proxy auth challenge with.
 *
 * Extracted from the background service worker so the (otherwise hard to
 * automate) credential-selection logic is unit-testable in isolation.
 *
 * Rules:
 *  - Look only at the currently active proxy config (and, for Auto-Proxy,
 *    its inline proxies and any existing configs referenced by its active
 *    rules, subscriptions, or fallback).
 *  - Consider every server slot that carries credentials (single, per-protocol,
 *    fallback, or Auto-Proxy inline/referenced proxies).
 *  - Prefer the server whose host matches the challenger; otherwise use the
 *    first server that has credentials.
 *  - Return `null` when there is no active config or none of its servers have
 *    credentials (the caller then defers to the browser's native dialog).
 */
export function selectActiveProxyCredentials(
  settings: AppSettings | null | undefined,
  challengerHost?: string
): { username: string; password: string } | null {
  if (!settings) return null

  const active = settings.proxyConfigs.find(
    (c) => c.isActive || (settings.activeScriptId && c.id === settings.activeScriptId)
  )
  if (!active) return null

  const servers: (ProxyServer | undefined)[] = [...collectRulesServers(active)]

  if (active.autoProxy) {
    const byId = new Map<string, ProxyConfig>()
    for (const cfg of settings.proxyConfigs) {
      if (cfg.id) byId.set(cfg.id, cfg)
    }

    for (const rule of active.autoProxy.rules ?? []) {
      if (!rule.enabled) continue
      if (rule.proxyType === 'inline') {
        servers.push(rule.inlineProxy)
      } else if (rule.proxyType === 'existing' && rule.proxyId) {
        servers.push(...collectRulesServers(byId.get(rule.proxyId)))
      }
    }

    for (const sub of active.autoProxy.subscriptions ?? []) {
      if (!sub.enabled) continue
      if (sub.proxyType === 'inline') {
        servers.push(sub.inlineProxy)
      } else if (sub.proxyType === 'existing' && sub.proxyId) {
        servers.push(...collectRulesServers(byId.get(sub.proxyId)))
      }
    }

    if (active.autoProxy.fallbackType === 'inline') {
      servers.push(active.autoProxy.fallbackInlineProxy)
    } else if (active.autoProxy.fallbackType === 'existing' && active.autoProxy.fallbackProxyId) {
      servers.push(...collectRulesServers(byId.get(active.autoProxy.fallbackProxyId)))
    }
  }

  const withCreds = servers.filter((s): s is ProxyServer => !!(s?.username || s?.password))
  if (withCreds.length === 0) return null

  const matched = challengerHost ? withCreds.find((s) => s.host === challengerHost) : undefined
  const chosen = matched ?? withCreds[0]
  return { username: chosen.username || '', password: chosen.password || '' }
}
