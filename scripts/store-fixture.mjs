// Shared zero-dependency Chrome CDP fixture for PACify Chrome Web Store assets.
// Launches headless Chrome with dist/ loaded via Extensions.loadUnpacked, seeds
// realistic proxy configurations and diagnostics into chrome.storage, and exposes
// helpers for screenshots, HTML composition, and screencast video capture.

import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const DIST = path.join(ROOT, 'dist')
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function resolveChrome() {
  const candidates = [
    process.env.CHROME,
    process.env.CHROME_BIN,
    process.env.CHROME_PATH,
    process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    path.join(os.homedir(), '.cache/chrome-for-testing/chrome-linux64/chrome'),
  ].filter(Boolean)
  const found = candidates.find((p) => existsSync(p))
  if (!found) {
    throw new Error('Could not find Chrome/Chromium binary. Set CHROME=/path/to/chrome.')
  }
  return found
}

let cachedMagick
export function resolveImageMagick() {
  if (cachedMagick) return cachedMagick
  for (const bin of ['magick', 'convert']) {
    try {
      execFileSync('which', [bin], { stdio: 'ignore' })
      cachedMagick = bin
      return bin
    } catch {
      // try next candidate
    }
  }
  throw new Error('ImageMagick not found. Install ImageMagick (`magick` or `convert`).')
}

export function runMagick(args) {
  const bin = resolveImageMagick()
  execFileSync(bin, args, { stdio: 'inherit' })
}

export class CdpClient {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Map()
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data))
      if (msg.id) {
        const entry = this.pending.get(msg.id)
        if (entry) {
          this.pending.delete(msg.id)
          if (msg.error) entry.reject(new Error(`${entry.method}: ${msg.error.message}`))
          else entry.resolve(msg.result)
        }
        return
      }
      if (msg.method) {
        const set = this.listeners.get(msg.method)
        if (set) {
          for (const fn of set) fn(msg.params, msg.sessionId)
        }
      }
    })
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++
    const payload = { id, method, params }
    if (sessionId) payload.sessionId = sessionId
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method })
      this.ws.send(JSON.stringify(payload))
    })
  }

  on(method, fn) {
    let set = this.listeners.get(method)
    if (!set) {
      set = new Set()
      this.listeners.set(method, set)
    }
    set.add(fn)
  }

  off(method, fn) {
    this.listeners.get(method)?.delete(fn)
  }

  close() {
    this.ws.close()
  }
}

async function connectCdp(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener(
      'error',
      (e) => reject(new Error(`CDP WebSocket error: ${e.message || e}`)),
      {
        once: true,
      }
    )
  })
  return new CdpClient(ws)
}

export function spawnChrome(userDataDir, { loadExtension = true } = {}) {
  const chrome = resolveChrome()
  const args = [
    `--user-data-dir=${userDataDir}`,
    '--headless=new',
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--hide-scrollbars',
    '--allow-file-access-from-files',
    '--font-render-hinting=none',
    ...(loadExtension ? ['--enable-unsafe-extension-debugging'] : []),
    ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    'about:blank',
  ]
  const proc = spawn(chrome, args, { stdio: ['ignore', 'pipe', 'pipe'] })
  const wsUrlPromise = new Promise((resolve, reject) => {
    let stderr = ''
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for Chrome DevTools URL.\n${stderr}`))
    }, 25_000)
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
      const match = stderr.match(/DevTools listening on (ws:\/\/\S+)/)
      if (match) {
        clearTimeout(timer)
        resolve(match[1])
      }
    })
    proc.once('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`Chrome exited early with code ${code}.\n${stderr}`))
    })
  })
  return { proc, wsUrlPromise }
}

async function stopChrome(proc, profile) {
  proc.kill('SIGTERM')
  await new Promise((r) => {
    proc.once('exit', r)
    setTimeout(() => {
      proc.kill('SIGKILL')
      r()
    }, 3000)
  })
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  } catch {
    // Ignore transient temp cleanup races
  }
}

export function createPageController(cdp, targetId, sessionId) {
  const send = (method, params = {}) => cdp.send(method, params, sessionId)

  const evalJs = async (expression) => {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (res.exceptionDetails) {
      const msg =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Evaluation error'
      throw new Error(msg)
    }
    return res.result?.value
  }

  const waitFor = async (expression, timeoutMs = 10_000, intervalMs = 60) => {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      try {
        const val = await evalJs(expression)
        if (val) return val
      } catch (err) {
        if (!String(err).includes('Execution context was destroyed')) throw err
      }
      await sleep(intervalMs)
    }
    throw new Error(`Timed out waiting for condition: ${expression.slice(0, 140)}`)
  }

  const setViewport = async (width, height, scale = 2) => {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: scale,
      mobile: false,
    })
  }

  const setThemeMedia = async (theme) => {
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: theme }],
    })
  }

  const navigate = async (url, waitMs = 300) => {
    await send('Page.enable')
    const loaded = new Promise((resolve) => {
      const handler = (_, sid) => {
        if (sid === sessionId) {
          cdp.off('Page.loadEventFired', handler)
          resolve()
        }
      }
      cdp.on('Page.loadEventFired', handler)
    })
    await send('Page.navigate', { url })
    await loaded
    await evalJs('document.fonts ? document.fonts.ready.then(() => true) : true')
    if (waitMs > 0) await sleep(waitMs)
  }

  const box = async (selector) => {
    const rect = await evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    })()`)
    if (!rect || rect.width === 0 || rect.height === 0) {
      throw new Error(`Element not visible for selector: ${selector}`)
    }
    return rect
  }

  const moveMouse = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  }

  const clickAt = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      clickCount: 1,
    })
    await sleep(60)
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      clickCount: 1,
    })
  }

  const click = async (selector) => {
    const r = await box(selector)
    await clickAt(r.x + r.width / 2, r.y + r.height / 2)
  }

  const type = async (text, delayMs = 60) => {
    for (const ch of text) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch })
      if (delayMs > 0) await sleep(delayMs)
    }
  }

  const pressKey = async (key, code = key, windowsVirtualKeyCode) => {
    const extra = windowsVirtualKeyCode ? { windowsVirtualKeyCode } : {}
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, ...extra })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, ...extra })
  }

  const screenshot = async (outPath, opts = {}) => {
    const params = { format: 'png', fromSurface: true }
    if (opts.clip) params.clip = opts.clip
    const { data } = await send('Page.captureScreenshot', params)
    writeFileSync(outPath, Buffer.from(data, 'base64'))
  }

  const close = async () => {
    try {
      await cdp.send('Target.closeTarget', { targetId })
    } catch {
      // Ignore already-closed target
    }
  }

  return {
    cdp,
    targetId,
    sessionId,
    send,
    eval: evalJs,
    waitFor,
    setViewport,
    setThemeMedia,
    navigate,
    box,
    moveMouse,
    clickAt,
    click,
    type,
    pressKey,
    screenshot,
    close,
  }
}

export const TOKYO_PAC_SCRIPT = `// Regional PAC routing for Asia-Pacific services
function FindProxyForURL(url, host) {
  if (isPlainHostName(host) || dnsDomainIs(host, ".local")) {
    return "DIRECT";
  }

  if (isInNet(host, "10.0.0.0", "255.0.0.0") ||
      isInNet(host, "192.168.0.0", "255.255.0.0")) {
    return "DIRECT";
  }

  // Route Japan staging and API gateways via Tokyo edge
  if (shExpMatch(host, "*.jp.acme.dev") ||
      shExpMatch(host, "api-apne1.acme.dev")) {
    return "SOCKS5 tokyo-gw.acme.dev:1080; DIRECT";
  }

  return "PROXY proxy.tokyo.acme.dev:8080; DIRECT";
}`

export function buildSeedData() {
  const now = Date.now()
  const settings = {
    quickSwitchEnabled: true,
    showQuickSettings: true,
    viewMode: 'list',
    activeScriptId: 'cfg-corp-auto',
    disableProxyOnStartup: false,
    autoReloadOnProxySwitch: true,
    proxyConfigs: [
      {
        id: 'cfg-corp-auto',
        name: 'Corp Auto-Proxy',
        color: '#2563eb',
        badgeLabel: 'CORP',
        quickSwitch: true,
        isActive: true,
        mode: 'pac_script',
        autoProxy: {
          rules: [
            {
              id: 'rule-1',
              pattern: '*.internal.acme.dev',
              matchType: 'wildcard',
              proxyType: 'existing',
              proxyId: 'cfg-staging-socks',
              enabled: true,
              priority: 0,
              description: 'Internal engineering portals via Staging SOCKS5',
            },
            {
              id: 'rule-2',
              pattern: '*.corp.acme.dev',
              matchType: 'wildcard',
              proxyType: 'existing',
              proxyId: 'cfg-staging-socks',
              enabled: true,
              priority: 1,
              description: 'Corporate admin & metrics dashboards',
            },
            {
              id: 'rule-3',
              pattern: 'api.sandbox.acme.dev',
              matchType: 'exact',
              proxyType: 'existing',
              proxyId: 'cfg-dev-http',
              enabled: true,
              priority: 2,
              description: 'Inspect sandbox API traffic in local Dev HTTP proxy',
            },
            {
              id: 'rule-4',
              pattern: '^https?://10\\.24\\.\\d+\\.\\d+',
              matchType: 'regex',
              proxyType: 'direct',
              enabled: true,
              priority: 3,
              description: 'Direct access to private lab VPC subnet',
            },
            {
              id: 'rule-5',
              pattern: '*.eu-edge.acme.dev',
              matchType: 'wildcard',
              proxyType: 'inline',
              inlineProxy: {
                scheme: 'https',
                host: 'eu-gw.acme.dev',
                port: '443',
              },
              enabled: true,
              priority: 4,
              description: 'EU staging edge via dedicated HTTPS gateway',
            },
          ],
          subscriptions: [
            {
              id: 'sub-corp-bypass',
              name: 'Acme Internal Bypass List',
              url: 'https://rules.acme.dev/corp-bypass.txt',
              format: 'domains',
              enabled: true,
              proxyType: 'direct',
              updateInterval: 1440,
              lastUpdated: now - 18 * 60 * 1000,
              ruleCount: 128,
            },
          ],
          fallbackType: 'direct',
        },
      },
      {
        id: 'cfg-staging-socks',
        name: 'Staging SOCKS5',
        color: '#7c3aed',
        badgeLabel: 'STG',
        quickSwitch: true,
        isActive: false,
        mode: 'fixed_servers',
        rules: {
          singleProxy: {
            scheme: 'socks5',
            host: 'proxy.staging.acme.dev',
            port: '1080',
          },
          bypassList: ['localhost', '127.0.0.1', '*.local'],
        },
      },
      {
        id: 'cfg-dev-http',
        name: 'Dev HTTP Proxy',
        color: '#059669',
        badgeLabel: 'DEV',
        quickSwitch: true,
        isActive: false,
        mode: 'fixed_servers',
        rules: {
          singleProxy: {
            scheme: 'http',
            host: '127.0.0.1',
            port: '8888',
          },
          bypassList: ['localhost'],
        },
      },
      {
        id: 'cfg-tokyo-pac',
        name: 'Tokyo PAC Script',
        color: '#ea580c',
        badgeLabel: 'TYO',
        quickSwitch: false,
        isActive: false,
        mode: 'pac_script',
        pacScript: {
          data: TOKYO_PAC_SCRIPT,
          mandatory: false,
        },
      },
    ],
  }

  const diagnostics = [
    {
      id: 'diag-1',
      timestamp: now - 4 * 60 * 1000,
      severity: 'info',
      type: 'PROXY_APPLIED',
      message: 'Activated Corp Auto-Proxy (5 rules, 1 subscription)',
      proxyName: 'Corp Auto-Proxy',
      proxyId: 'cfg-corp-auto',
      read: true,
    },
    {
      id: 'diag-2',
      timestamp: now - 18 * 60 * 1000,
      severity: 'info',
      type: 'SUBSCRIPTION_UPDATED',
      message: 'Refreshed Acme Internal Bypass List (128 domains)',
      proxyName: 'Corp Auto-Proxy',
      proxyId: 'cfg-corp-auto',
      read: true,
    },
    {
      id: 'diag-3',
      timestamp: now - 95 * 60 * 1000,
      severity: 'warning',
      type: 'PAC_FALLBACK',
      message: 'Staging SOCKS5 bypass matched localhost — routed DIRECT',
      proxyName: 'Staging SOCKS5',
      proxyId: 'cfg-staging-socks',
      read: true,
    },
  ]

  return {
    syncData: {
      settings,
      settings_meta: { chunks: 0 },
      preferences: { notifications: true, loggingEnabled: true },
    },
    localData: {
      'pacify.showOnboarding': false,
      'options.activeTab': 'proxy-configs',
      'theme-preference': 'light',
      'auto_rules_cfg-corp-auto': settings.proxyConfigs[0].autoProxy.rules,
      'sub_rules_cfg-corp-auto': {
        'sub-corp-bypass': ['*.intranet.acme.dev', '*.status.acme.dev', 'wiki.acme.dev'],
      },
      diagnostic_logs: diagnostics,
    },
  }
}

export async function launchBlankChrome() {
  const profile = mkdtempSync(path.join(os.tmpdir(), 'pacify-render-'))
  const { proc, wsUrlPromise } = spawnChrome(profile, { loadExtension: false })
  const wsUrl = await wsUrlPromise
  const cdp = await connectCdp(wsUrl)

  const openHtml = async (filePath, { width, height, scale = 1 }) => {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
    const page = createPageController(cdp, targetId, sessionId)
    await page.setViewport(width, height, scale)
    await page.navigate(`file://${filePath}`, 250)
    return page
  }

  const close = async () => {
    cdp.close()
    await stopChrome(proc, profile)
  }

  return { cdp, openHtml, close }
}

export async function launchFixture() {
  if (!existsSync(path.join(DIST, 'manifest.json'))) {
    throw new Error(`No built extension found at ${DIST}. Run "bun run build" first.`)
  }

  const profile = mkdtempSync(path.join(os.tmpdir(), 'pacify-store-'))
  const { proc, wsUrlPromise } = spawnChrome(profile, { loadExtension: true })
  const wsUrl = await wsUrlPromise
  const cdp = await connectCdp(wsUrl)

  const { id: extId } = await cdp.send('Extensions.loadUnpacked', { path: DIST })
  if (!extId) {
    await stopChrome(proc, profile)
    throw new Error('Failed to load unpacked extension via CDP Extensions.loadUnpacked')
  }

  // Create a long-lived helper page inside the extension origin to seed storage
  // and switch theme preferences cleanly before opening target pages.
  const { targetId: seedTargetId } = await cdp.send('Target.createTarget', {
    url: `chrome-extension://${extId}/options.html`,
  })
  const { sessionId: seedSessionId } = await cdp.send('Target.attachToTarget', {
    targetId: seedTargetId,
    flatten: true,
  })
  const seedPage = createPageController(cdp, seedTargetId, seedSessionId)
  await sleep(600)

  const seed = async () => {
    const { syncData, localData } = buildSeedData()
    await seedPage.eval(`(async () => {
      await chrome.storage.sync.clear();
      await chrome.storage.local.clear();
      await chrome.storage.local.set(${JSON.stringify(localData)});
      await chrome.storage.sync.set(${JSON.stringify(syncData)});
      // Activate the primary Auto-Proxy config cleanly in Chrome's proxy API
      const active = ${JSON.stringify(syncData.settings.proxyConfigs[0])};
      await chrome.runtime.sendMessage({ type: 'SET_PROXY', proxy: active });
      // Keep diagnostics cleanly marked read after activation
      await chrome.storage.local.set({ diagnostic_logs: ${JSON.stringify(localData.diagnostic_logs)} });
      return true;
    })()`)
    await sleep(300)
  }

  await seed()

  const setTheme = async (theme) => {
    await seedPage.eval(
      `chrome.storage.local.set({ 'theme-preference': ${JSON.stringify(theme)} })`
    )
  }

  const setActiveTab = async (tab) => {
    await seedPage.eval(`chrome.storage.local.set({ 'options.activeTab': ${JSON.stringify(tab)} })`)
  }

  const openPage = async (pagePath, { theme = 'light', width, height, scale = 2 } = {}) => {
    const defaultW = pagePath.includes('popup') ? 384 : 1280
    const defaultH = pagePath.includes('popup') ? 540 : 800
    const w = width ?? defaultW
    const h = height ?? defaultH

    await setTheme(theme)

    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
    const page = createPageController(cdp, targetId, sessionId)
    await page.setViewport(w, h, scale)
    await page.setThemeMedia(theme)
    await page.navigate(`chrome-extension://${extId}/${pagePath}`, 100)

    // Ensure PACify mounted and applied the requested theme class
    await page.waitFor(`(() => {
      const dark = document.documentElement.classList.contains('dark');
      const wantsDark = ${JSON.stringify(theme === 'dark')};
      if (dark !== wantsDark) return false;
      return Boolean(document.querySelector('h1'));
    })()`)

    // Wait for loading skeleton (if popup) to finish
    await page.waitFor(`!document.querySelector('[data-testid="popup-loading"]')`)
    await sleep(350)
    return page
  }

  const openPopup = async (opts = {}) => {
    const page = await openPage('popup.html', { width: 384, height: 540, ...opts })
    // Guard against missing `turnOff` i18n key returning raw key name in current dist
    await page.eval(`(() => {
      for (const btn of document.querySelectorAll('button')) {
        if (btn.textContent?.trim() === 'turnOff') btn.textContent = 'Turn off';
      }
      new MutationObserver(() => {
        for (const btn of document.querySelectorAll('button')) {
          if (btn.textContent?.trim() === 'turnOff') btn.textContent = 'Turn off';
        }
      }).observe(document.body, { childList: true, subtree: true });
    })()`)
    return page
  }
  const openOptions = (opts = {}) => openPage('options.html', { width: 1280, height: 800, ...opts })

  const close = async () => {
    cdp.close()
    await stopChrome(proc, profile)
  }

  return {
    cdp,
    extId,
    seed,
    setTheme,
    setActiveTab,
    openPage,
    openPopup,
    openOptions,
    close,
  }
}
