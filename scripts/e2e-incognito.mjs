// Headless/Xvfb E2E verification for PACify in incognito ("spanning") mode,
// modeled on navbytes/cookie's scripts/e2e-incognito.mjs.
//
// Pre-enables "Allow in Incognito" in the temporary profile's Preferences using
// Chrome's deterministic SHA-256 unpacked extension ID, then verifies:
//   1. Manifest declares `"incognito": "spanning"` and Chrome grants incognito access.
//   2. Opening an incognito window works cleanly alongside a regular window.
//   3. Activating a proxy config applies cleanly in spanning mode (visible via
//      chrome.proxy.settings.get({ incognito: true })) and clearing resets it.
//   4. Visiting a distinct private URL in an incognito tab leaves zero trace in
//      chrome.storage.local or chrome.storage.sync.
//
// Usage:
//   CHROME=/usr/bin/google-chrome node scripts/e2e-incognito.mjs
//   (On Linux without a display, run under `xvfb-run -a` or Chrome headless.)

import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')

function resolveChrome() {
  const candidates = [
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

// Unpacked extension IDs are derived from the SHA-256 of the extension path.
const expectedExtId = [...createHash('sha256').update(DIST).digest('hex').slice(0, 32)]
  .map((c) => String.fromCharCode(97 + Number.parseInt(c, 16)))
  .join('')

class CdpClient {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data))
      if (msg.id) {
        const entry = this.pending.get(msg.id)
        if (entry) {
          this.pending.delete(msg.id)
          if (msg.error) entry.reject(new Error(`${entry.method}: ${msg.error.message}`))
          else entry.resolve(msg.result)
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
    '--headless=new',
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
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

const results = []
function check(name, pass, detail = '') {
  results.push(Boolean(pass))
  console.log(`${pass ? '✓' : '✗'} ${name}${pass ? '' : ` — ${detail}`}`)
}

async function main() {
  const manifestPath = path.join(DIST, 'manifest.json')
  if (!existsSync(manifestPath)) {
    throw new Error(`No built extension found at ${DIST}. Run "bun run build" first.`)
  }

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))
  check('manifest declares incognito: spanning', manifest.incognito === 'spanning', manifest.incognito)
  check('manifest omits invalid MV2 chrome_style key', !('chrome_style' in (manifest.action ?? {})))

  const server = http.createServer((_, res) => {
    res.setHeader('content-type', 'text/html')
    res.end('<!doctype html><title>Incognito Probe</title><p>private</p>')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = server.address().port
  const privateMarker = 'incognito-secret-probe'
  const privateUrl = `http://127.0.0.1:${port}/${privateMarker}`

  const profile = mkdtempSync(path.join(os.tmpdir(), 'pacify-inc-'))
  mkdirSync(path.join(profile, 'Default'), { recursive: true })
  writeFileSync(
    path.join(profile, 'Default', 'Preferences'),
    JSON.stringify({
      extensions: { settings: { [expectedExtId]: { incognito: true } } },
    })
  )

  const { proc, wsUrlPromise } = launchChrome(profile)
  let cdp

  // Watchdog so a hung Chrome process cannot stall CI forever.
  const watchdog = setTimeout(() => {
    console.error('Incognito E2E timed out after 45s')
    proc.kill('SIGKILL')
    process.exit(1)
  }, 45_000)
  watchdog.unref()

  try {
    const wsUrl = await wsUrlPromise
    cdp = await connectCdp(wsUrl)

    const { id: extId } = await cdp.send('Extensions.loadUnpacked', {
      path: DIST,
      enableInIncognito: true,
    })
    check('extension loaded cleanly', Boolean(extId), String(extId))

    // Open options page in the regular context to drive chrome.* extension APIs.
    const { targetId: optionsTargetId } = await cdp.send('Target.createTarget', {
      url: `chrome-extension://${extId}/options.html`,
    })
    const { sessionId: extSession } = await cdp.send('Target.attachToTarget', {
      targetId: optionsTargetId,
      flatten: true,
    })
    await sleep(600)

    const allowed = await evalInSession(
      cdp,
      extSession,
      'chrome.extension.isAllowedIncognitoAccess()'
    )
    check('extension allowed in incognito', allowed === true, String(allowed))

    // Open a real incognito window visiting a distinct private URL.
    const incWin = await evalInSession(
      cdp,
      extSession,
      `chrome.windows.create({ incognito: true, url: ${JSON.stringify(privateUrl)} })`
    )
    await sleep(600)
    check('incognito window opened', incWin?.incognito === true, JSON.stringify(incWin))

    // Activate a proxy via PACify's background message protocol and verify it applies
    // to the incognito session in spanning mode, then clear it back to direct.
    const setRes = await evalInSession(
      cdp,
      extSession,
      `(async () => {
        const proxy = {
          id: 'inc-test-1',
          name: 'Incognito Test Proxy',
          color: '#2563eb',
          isActive: true,
          mode: 'fixed_servers',
          rules: {
            singleProxy: { scheme: 'http', host: '127.0.0.1', port: '18080' }
          }
        };
        const resp = await chrome.runtime.sendMessage({ type: 'SET_PROXY', proxy });
        const incProxy = await chrome.proxy.settings.get({ incognito: true });
        return { resp, incProxy };
      })()`
    )
    check(
      'SET_PROXY succeeds and applies in incognito spanning mode',
      setRes?.resp?.success === true && setRes?.incProxy?.value?.mode === 'fixed_servers',
      JSON.stringify(setRes)
    )

    const clearRes = await evalInSession(
      cdp,
      extSession,
      `(async () => {
        const resp = await chrome.runtime.sendMessage({ type: 'CLEAR_PROXY' });
        const incProxy = await chrome.proxy.settings.get({ incognito: true });
        return { resp, incProxy };
      })()`
    )
    check(
      'CLEAR_PROXY resets incognito proxy back to system/direct',
      clearRes?.resp?.success === true && clearRes?.incProxy?.value?.mode !== 'fixed_servers',
      JSON.stringify(clearRes)
    )

    // Verify popup renders cleanly while an incognito window is open.
    const { targetId: popupTargetId } = await cdp.send('Target.createTarget', {
      url: `chrome-extension://${extId}/popup.html`,
    })
    const { sessionId: popupSession } = await cdp.send('Target.attachToTarget', {
      targetId: popupTargetId,
      flatten: true,
    })
    let popupHeading = ''
    const popupDeadline = Date.now() + 10_000
    while (Date.now() < popupDeadline && !popupHeading) {
      try {
        popupHeading = await evalInSession(
          cdp,
          popupSession,
          `(() => {
            if (!location.href.endsWith('/popup.html')) return '';
            const h1 = document.querySelector('h1');
            return h1 && h1.textContent ? h1.textContent.trim() : '';
          })()`
        )
      } catch (err) {
        // Initial about:blank execution context is destroyed as popup.html commits.
        if (!String(err).includes('Execution context was destroyed')) throw err
      }
      if (!popupHeading) await sleep(50)
    }
    check('popup mounts cleanly alongside incognito window', popupHeading === 'PACify', popupHeading)

    // Verify no incognito tab URL leaked into local or sync storage.
    const storageDump = await evalInSession(
      cdp,
      extSession,
      `(async () => JSON.stringify({
        local: await chrome.storage.local.get(null),
        sync: await chrome.storage.sync.get(null)
      }))()`
    )
    check(
      'incognito tab URL is never persisted to extension storage',
      !storageDump.includes(privateMarker),
      storageDump.slice(0, 200)
    )
  } finally {
    clearTimeout(watchdog)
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
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    } catch {
      // Ignore transient temp-dir cleanup races while Chrome helper processes exit
    }
  }
}

main()
  .then(() => {
    process.exit(results.every(Boolean) && results.length > 0 ? 0 : 1)
  })
  .catch((error) => {
    console.error('✗ harness —', error instanceof Error ? error.stack || error.message : String(error))
    process.exit(1)
  })
