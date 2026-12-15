// Measures how long PACify's toolbar popup takes to open, driven through the
// real toolbar action (CDP Extensions.triggerAction), not by navigating a tab
// to the popup URL. Chrome shows the popup bubble only once the popup
// document's `load` event has fired, so `load` below is when the user first
// sees anything.
//
// Usage:
//   CHROME=/usr/bin/google-chrome node scripts/perf-popup-open.mjs [options]
//   (On Linux without a display, run under `xvfb-run -a`.)
//
// Options:
//   --scenario <name>   warm (default) | cold | many
//                         warm: click repeatedly, worker alive
//                         cold: idle before each click until the worker stops
//                         many: seed 30 proxy configs + 200 Auto-Proxy rules
//   --trials <n>        clicks to time (default 4)
//   --idle <seconds>    idle before each click (default: 35 for cold, else 0)
//   --dist <dir>        unpacked build to load (default ./dist)
//   --chrome <path>     Chrome/Chromium executable (or CHROME / CHROME_PATH env)
//
// Output: one JSON line per click, times in ms since the click:
//   target   popup target created      navStart  popup navigation started
//   fcp      first contentful paint    load      load event (bubble shown)
//   list     first proxy row rendered  rows      proxy rows rendered

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? def : args[i + 1]
}

const SCENARIO = opt('scenario', 'warm')
const TRIALS = Number(opt('trials', '4'))
const IDLE_S = Number(opt('idle', SCENARIO === 'cold' ? '35' : '0'))
const DIST = path.resolve(opt('dist', 'dist'))

function resolveChrome() {
  const candidates = [
    opt('chrome'),
    process.env.CHROME,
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

const CHROME = resolveChrome()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class CdpClient {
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
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method)
        if (handlers) {
          for (const fn of [...handlers]) fn(msg.params, msg.sessionId)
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
    if (!this.listeners.has(method)) this.listeners.set(method, new Set())
    this.listeners.get(method).add(fn)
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
    ws.addEventListener('error', (e) => reject(new Error(`CDP WebSocket error: ${e.message || e}`)), {
      once: true,
    })
  })
  return new CdpClient(ws)
}

function launchChrome(userDataDir) {
  const chromeArgs = [
    `--user-data-dir=${userDataDir}`,
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1280,900',
    '--enable-unsafe-extension-debugging',
    ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    'about:blank',
  ]
  const proc = spawn(CHROME, chromeArgs, { stdio: ['ignore', 'pipe', 'pipe'] })

  const wsUrlPromise = new Promise((resolve, reject) => {
    let stderr = ''
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for Chrome DevTools URL.\n${stderr}`))
    }, 20000)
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

function makeSeedSettings() {
  const count = SCENARIO === 'many' ? 30 : 3
  const configs = []
  for (let i = 0; i < count; i++) {
    configs.push({
      id: `perf-proxy-${i}`,
      name: `Proxy ${i + 1}`,
      color: i % 2 === 0 ? '#2563eb' : '#10b981',
      isActive: i === 0,
      quickSwitch: i < 3,
      mode: 'fixed_servers',
      rules: {
        singleProxy: { scheme: 'http', host: '127.0.0.1', port: String(8080 + i) },
      },
    })
  }
  if (SCENARIO === 'many') {
    configs.push({
      id: 'perf-auto-1',
      name: 'Auto-Proxy Rules',
      color: '#8b5cf6',
      isActive: false,
      quickSwitch: true,
      mode: 'pac_script',
      autoProxy: {
        rules: Array.from({ length: 200 }, (_, i) => ({
          id: `rule-${i}`,
          pattern: `*.service-${i}.example.com`,
          matchType: 'wildcard',
          proxyType: 'existing',
          proxyId: 'perf-proxy-0',
          enabled: true,
          priority: i,
        })),
        fallbackType: 'direct',
      },
    })
  }
  return {
    quickSwitchEnabled: false,
    showQuickSettings: true,
    viewMode: 'grid',
    activeScriptId: 'perf-proxy-0',
    proxyConfigs: configs,
    disableProxyOnStartup: false,
    autoReloadOnProxySwitch: false,
  }
}

async function evalInSession(cdp, sessionId, expression) {
  const res = await cdp.send(
    'Runtime.evaluate',
    { expression, awaitPromise: true, returnByValue: true },
    sessionId
  )
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.text || 'Evaluation error')
  }
  return res.result?.value
}

async function main() {
  if (!existsSync(path.join(DIST, 'manifest.json'))) {
    throw new Error(`No built extension found at ${DIST}. Run "bun run build" first.`)
  }

  const server = http.createServer((_, res) => {
    res.setHeader('content-type', 'text/html')
    res.end('<!doctype html><title>PACify Perf Test</title><p>ok</p>')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = server.address().port
  const testUrl = `http://127.0.0.1:${port}/`

  const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'pacify-perf-'))
  const { proc, wsUrlPromise } = launchChrome(userDataDir)
  let cdp

  try {
    const wsUrl = await wsUrlPromise
    cdp = await connectCdp(wsUrl)
    await cdp.send('Target.setDiscoverTargets', { discover: true })

    // Load unpacked extension over CDP (works on Chrome 137+ and Chromium).
    const { id: extId } = await cdp.send('Extensions.loadUnpacked', { path: DIST })
    console.error(`extension ${extId} loaded from ${DIST}`)

    // Seed deterministic settings via a short-lived options page target.
    const { targetId: seedTargetId } = await cdp.send('Target.createTarget', {
      url: `chrome-extension://${extId}/options.html`,
    })
    const { sessionId: seedSession } = await cdp.send('Target.attachToTarget', {
      targetId: seedTargetId,
      flatten: true,
    })
    await sleep(600)
    const seed = makeSeedSettings()
    const seedJson = JSON.stringify(seed)
    const syncPayload = {}
    if (seedJson.length <= 7000) {
      syncPayload.settings = seed
      syncPayload.settings_meta = { chunks: 0 }
    } else {
      const chunkSize = 6000
      const chunks = []
      for (let offset = 0; offset < seedJson.length; offset += chunkSize) {
        chunks.push(seedJson.slice(offset, offset + chunkSize))
      }
      chunks.forEach((chunk, idx) => {
        syncPayload[`settings_${idx}`] = chunk
      })
      syncPayload.settings = null
      syncPayload.settings_meta = { chunks: chunks.length, length: seedJson.length }
    }
    await evalInSession(
      cdp,
      seedSession,
      `(async () => {
        await chrome.storage.local.set({ 'pacify.showOnboarding': false });
        await chrome.storage.sync.set(${JSON.stringify(syncPayload)});
      })()`
    )
    await cdp.send('Target.closeTarget', { targetId: seedTargetId })

    // Navigate a regular tab to the local test page and focus it.
    const { targetId: pageTargetId } = await cdp.send('Target.createTarget', { url: testUrl })
    await cdp.send('Target.activateTarget', { targetId: pageTargetId })
    await sleep(600)

    // Extensions.triggerAction requires a `type: 'tab'` targetId (not `type: 'page'`).
    const { targetInfos: allTargets } = await cdp.send('Target.getTargets', {
      filter: [{ type: 'tab', exclude: false }],
    })
    const tabTarget =
      allTargets.find((t) => t.type === 'tab' && t.url.startsWith(testUrl)) ||
      allTargets.find((t) => t.type === 'tab')
    if (!tabTarget) {
      throw new Error('Could not find a tab-type CDP target for Extensions.triggerAction')
    }

    const popupUrl = `chrome-extension://${extId}/popup.html`

    for (let i = 0; i < TRIALS; i++) {
      if (IDLE_S > 0) {
        console.error(`idle ${IDLE_S}s ...`)
        await sleep(IDLE_S * 1000)
      }

      const { targetInfos: beforeTargets } = await cdp.send('Target.getTargets')
      const workerAlive = beforeTargets.some(
        (t) => t.type === 'service_worker' && t.url.includes(extId)
      )

      let cancelWait
      const popupCreated = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          cleanup()
          reject(new Error('Timed out waiting for popup target'))
        }, 30000)
        function cleanup() {
          clearTimeout(timer)
          cdp.off('Target.targetCreated', onCreated)
          cdp.off('Target.targetInfoChanged', onChanged)
        }
        cancelWait = cleanup
        function match(targetInfo) {
          if (targetInfo?.url === popupUrl) {
            cleanup()
            resolve(targetInfo)
          }
        }
        function onCreated({ targetInfo }) {
          match(targetInfo)
        }
        function onChanged({ targetInfo }) {
          match(targetInfo)
        }
        cdp.on('Target.targetCreated', onCreated)
        cdp.on('Target.targetInfoChanged', onChanged)
      })

      const t0 = Date.now()
      try {
        await cdp.send('Extensions.triggerAction', {
          id: extId,
          targetId: tabTarget.targetId,
        })
      } catch (err) {
        cancelWait()
        throw err
      }

      const popupTarget = await popupCreated
      const tTarget = Date.now() - t0

      const { sessionId: popupSession } = await cdp.send('Target.attachToTarget', {
        targetId: popupTarget.targetId,
        flatten: true,
      })

      const metrics = await evalInSession(
        cdp,
        popupSession,
        `(async () => {
          if (document.readyState !== 'complete') {
            await new Promise((r) => window.addEventListener('load', r, { once: true }));
          }
          const fcp = await new Promise((res) => {
            const e = performance.getEntriesByName('first-contentful-paint')[0];
            if (e) return res(e.startTime);
            const obs = new PerformanceObserver((l) => {
              const paint = l.getEntriesByName('first-contentful-paint')[0] || l.getEntries()[0];
              if (paint) {
                obs.disconnect();
                res(paint.startTime);
              }
            });
            obs.observe({ type: 'paint', buffered: true });
            setTimeout(() => { obs.disconnect(); res(0); }, 5000);
          });
          const nav = performance.getEntriesByType('navigation')[0];
          const deadline = Date.now() + 15000;
          let rows = 0;
          let listTime = Date.now();
          while (Date.now() < deadline) {
            rows = document.querySelectorAll('[data-testid="popup-proxy-row"]').length;
            if (rows > 0) {
              listTime = Date.now();
              break;
            }
            await new Promise((r) => setTimeout(r, 10));
          }
          return {
            origin: performance.timeOrigin,
            fcp,
            load: nav ? nav.loadEventEnd : 0,
            listTime,
            rows,
          };
        })()`
      )

      console.log(
        JSON.stringify({
          scenario: SCENARIO,
          trial: i + 1,
          workerAliveBeforeClick: workerAlive,
          target: tTarget,
          navStart: Math.round(metrics.origin - t0),
          fcp: Math.round(metrics.origin + metrics.fcp - t0),
          load: Math.round(metrics.origin + metrics.load - t0),
          list: Math.round(metrics.listTime - t0),
          rows: metrics.rows,
        })
      )

      await cdp.send('Target.closeTarget', { targetId: popupTarget.targetId }).catch(() => {})
      await sleep(500)
    }
  } finally {
    cdp?.close()
    proc.kill('SIGTERM')
    await new Promise((r) => {
      proc.once('exit', r)
      setTimeout(() => {
        proc.kill('SIGKILL')
        r()
      }, 3000)
    })
    server.close()
    try {
      rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    } catch {
      // Ignore transient temp-dir cleanup races while Chrome helper processes exit
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error))
  process.exitCode = 1
})
