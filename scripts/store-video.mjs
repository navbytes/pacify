// Builds the silent Chrome Web Store promo video (1920x1080, 30fps, H.264)
// at store-listing/assets/video/pacify-promo.mp4.
//
// Records live scripted UI interactions in headless Chrome via CDP
// Page.startScreencast (with an injected animated cursor + click feedback)
// piped into ffmpeg at a steady 30fps, then composites title/caption frames,
// rounded-corner masks, Ken Burns zoompan options scenes, and 0.9s xfade
// transitions.
//
// Usage: node scripts/store-video.mjs

import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchBlankChrome, launchFixture, runMagick, sleep } from './store-fixture.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(ROOT, 'store-listing', 'source')
const OUT = path.join(ROOT, 'store-listing', 'assets', 'video')
const ICON128 = path.join(ROOT, 'icons', 'icon128.png')
const TMP = path.join(os.tmpdir(), 'pacify-store-video')

rmSync(TMP, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
mkdirSync(TMP, { recursive: true })

for (const req of [
  'bg/hero.jpg',
  'bg/light.jpg',
  'raw/options-pac-light.png',
  'raw/options-configs-light.png',
]) {
  const full = path.join(SRC, req)
  if (!existsSync(full)) {
    throw new Error(
      `Missing required source asset: ${full}. Run "bun run store:screenshots" first.`
    )
  }
}

const ff = (...args) =>
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' })

function probeDuration(file) {
  const out = execFileSync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    file,
  ])
    .toString()
    .trim()
  return Number.parseFloat(out)
}

// Injected animated cursor with smooth click scale feedback for headless recording
const CURSOR_SCRIPT = `(() => {
  if (document.getElementById('__pacify_demo_cursor')) return;
  const d = document.createElement('div');
  d.id = '__pacify_demo_cursor';
  d.style.cssText = [
    'position:fixed',
    'z-index:2147483647',
    'width:22px',
    'height:22px',
    'border-radius:50%',
    'background:rgba(37,99,235,0.82)',
    'border:2.5px solid #ffffff',
    'box-shadow:0 3px 12px rgba(15,23,42,0.45)',
    'pointer-events:none',
    'transform:translate(-50%,-50%) scale(1)',
    'left:-60px',
    'top:-60px',
    'transition:transform 0.1s ease-out',
  ].join(';');
  document.body.appendChild(d);
  window.addEventListener('mousemove', (e) => {
    d.style.left = e.clientX + 'px';
    d.style.top = e.clientY + 'px';
  }, true);
  window.addEventListener('mousedown', () => {
    d.style.transform = 'translate(-50%,-50%) scale(0.72)';
  }, true);
  window.addEventListener('mouseup', () => {
    d.style.transform = 'translate(-50%,-50%) scale(1)';
  }, true);
})()`

// Records a CDP page via Page.startScreencast, pacing latest frames at exact 30fps
// into ffmpeg stdin so pauses and motion both play back at true wall-clock speed.
async function recordScreencast(page, outFile, { width, height, scale = 2, fps = 30 }, script) {
  await page.eval(CURSOR_SCRIPT)

  const ffProc = spawn(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-framerate',
      String(fps),
      '-i',
      'pipe:0',
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '16',
      outFile,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] }
  )

  let latestFrame = null
  const onFrame = (params, sid) => {
    if (sid !== page.sessionId) return
    latestFrame = Buffer.from(params.data, 'base64')
    page.send('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {})
  }
  page.cdp.on('Page.screencastFrame', onFrame)

  await page.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 94,
    maxWidth: Math.round(width * scale),
    maxHeight: Math.round(height * scale),
    everyNthFrame: 1,
  })

  // Trigger an initial frame immediately via a tiny cursor nudge
  let cursorPos = { x: Math.round(width * 0.5), y: Math.round(height * 0.85) }
  await page.moveMouse(cursorPos.x, cursorPos.y)
  const frameWaitStart = Date.now()
  while (!latestFrame && Date.now() - frameWaitStart < 3000) {
    await sleep(30)
  }
  if (!latestFrame) {
    // Fallback initial frame via captureScreenshot if compositor didn't push one
    const { data } = await page.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 94,
      fromSurface: true,
    })
    latestFrame = Buffer.from(data, 'base64')
  }

  let running = true
  let writing = false
  const intervalMs = 1000 / fps
  const ticker = setInterval(() => {
    if (!running || !latestFrame || writing || ffProc.stdin.destroyed) return
    writing = true
    const ok = ffProc.stdin.write(latestFrame)
    if (ok) {
      writing = false
    } else {
      ffProc.stdin.once('drain', () => {
        writing = false
      })
    }
  }, intervalMs)

  const glideTo = async (tx, ty, steps = 22) => {
    const sx = cursorPos.x
    const sy = cursorPos.y
    for (let i = 1; i <= steps; i++) {
      // Ease in-out cubic
      const t = i / steps
      const ease = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
      const nx = sx + (tx - sx) * ease
      const ny = sy + (ty - sy) * ease
      await page.moveMouse(nx, ny)
      await sleep(16)
    }
    cursorPos = { x: tx, y: ty }
  }

  const glideClick = async (selector) => {
    const r = await page.box(selector)
    const tx = r.x + r.width / 2
    const ty = r.y + r.height / 2
    await glideTo(tx, ty)
    await sleep(80)
    await page.clickAt(tx, ty)
  }

  const glideClickText = async (selector, textSubstr) => {
    const r = await page.eval(`(() => {
      const target = ${JSON.stringify(textSubstr.toLowerCase())};
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((n) =>
        n.textContent?.toLowerCase().includes(target)
      );
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, width: b.width, height: b.height };
    })()`)
    if (!r || r.width === 0) {
      throw new Error(`Text target "${textSubstr}" not visible under selector "${selector}"`)
    }
    const tx = r.x + r.width / 2
    const ty = r.y + r.height / 2
    await glideTo(tx, ty)
    await sleep(80)
    await page.clickAt(tx, ty)
  }

  try {
    await script({ glideTo, glideClick, glideClickText })
  } finally {
    running = false
    clearInterval(ticker)
    await page.send('Page.stopScreencast').catch(() => {})
    page.cdp.off('Page.screencastFrame', onFrame)
    ffProc.stdin.end()
    await new Promise((resolve, reject) => {
      ffProc.once('exit', (code) => {
        if (code === 0) resolve()
        else reject(new Error(`ffmpeg exited with code ${code} while recording ${outFile}`))
      })
    })
  }

  return outFile
}

// 1. Record live extension clips
const clipPopupFile = path.join(TMP, 'clip-popup.mp4')
const clipAutoProxyFile = path.join(TMP, 'clip-autoproxy.mp4')

const fixture = await launchFixture()
try {
  // Clip 1: Popup switching proxies & toggling direct mode (light theme)
  const popup = await fixture.openPopup({ theme: 'light', width: 384, height: 540, scale: 2 })
  await popup.waitFor(`document.querySelectorAll('[data-testid="popup-proxy-row"]').length >= 4`)
  const popupHeight = await popup.eval(`(() => {
    const root = document.querySelector('#app > div');
    return root ? Math.ceil(root.getBoundingClientRect().height) : 426;
  })()`)
  const clampedH = Math.max(380, Math.min(540, popupHeight))
  await popup.setViewport(384, clampedH, 2)
  await sleep(200)

  await recordScreencast(
    popup,
    clipPopupFile,
    { width: 384, height: clampedH, scale: 2, fps: 30 },
    async ({ glideClick, glideClickText }) => {
      await sleep(1000)
      await glideClickText('[data-testid="popup-proxy-row"]', 'Staging SOCKS5')
      await sleep(1250)
      await glideClickText('[data-testid="popup-proxy-row"]', 'Dev HTTP Proxy')
      await sleep(1150)
      await glideClick('[data-testid="popup-direct-row"]')
      await sleep(1150)
      await glideClickText('[data-testid="popup-proxy-row"]', 'Corp Auto-Proxy')
      await sleep(1000)
    }
  )
  await popup.close()

  // Clip 2: Dark-mode Auto-Proxy rule editor -> live URL Pattern Tester
  await fixture.setActiveTab('proxy-configs')
  const options = await fixture.openOptions({ theme: 'dark', width: 1280, height: 800, scale: 1.5 })
  await options.waitFor(
    `Boolean(document.querySelector('[data-testid="proxy-item-Corp Auto-Proxy"]'))`
  )
  await options.click('[data-testid="proxy-item-Corp Auto-Proxy"] button[aria-label*="Edit"]')
  await options.waitFor(`Boolean(document.querySelector('#auto-proxy-title'))`)
  await options.waitFor(`document.body.innerText.includes('*.internal.acme.dev')`)
  await sleep(350)

  await recordScreencast(
    options,
    clipAutoProxyFile,
    { width: 1280, height: 800, scale: 1.5, fps: 30 },
    async ({ glideClick, glideClickText }) => {
      await sleep(1100)
      await glideClickText('button', 'Test a URL')
      await options.waitFor(`Boolean(document.querySelector('[data-testid="test-url-input"]'))`)
      await sleep(450)
      await glideClick('[data-testid="test-url-input"]')
      await sleep(180)
      await options.type('https://git.internal.acme.dev', 26)
      await sleep(250)
      await glideClick('[data-testid="test-pattern-btn"]')
      await options.waitFor(`document.body.innerText.includes('Pattern matches')`)
      await sleep(2400)
    }
  )
  await options.close()
} finally {
  await fixture.close()
}

// 2. Render 1920x1080 scene backdrop/caption frames
const fileUrl = (p) => `file://${p}`
const srcUrl = (rel) => fileUrl(path.join(SRC, rel))

const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

const CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1920px; height: 1080px; overflow: hidden; position: relative;
    font-family: ${FONT}; -webkit-font-smoothing: antialiased; color: #ffffff;
  }
  .bg { position: absolute; inset: 0; background-size: cover; background-position: center; }
  .scrim-left::after {
    content: ''; position: absolute; inset: 0;
    background: linear-gradient(90deg, rgba(8,20,56,0.58) 0%, rgba(8,20,56,0.22) 50%, rgba(8,20,56,0.04) 100%);
  }
  .scrim-top::after {
    content: ''; position: absolute; inset: 0;
    background: linear-gradient(180deg, rgba(6,16,48,0.54) 0%, rgba(6,16,48,0.12) 45%, rgba(6,16,48,0.02) 100%);
  }
  .copy { position: absolute; z-index: 2; text-shadow: 0 3px 30px rgba(6,16,48,0.45); }
  .copy.dark { color: #0f1d3d; text-shadow: none; }
  h1 { font-weight: 800; letter-spacing: -2.2px; line-height: 1.06; }
  p { font-weight: 500; line-height: 1.36; color: rgba(241,245,255,0.94); text-shadow: 0 2px 18px rgba(6,16,48,0.45); }
  .copy.dark p { color: #334155; text-shadow: none; }
  .win {
    position: absolute; z-index: 3; border-radius: 24px;
    background: #0f172a;
    box-shadow: 0 54px 120px -24px rgba(4,12,42,0.72), 0 0 0 1px rgba(255,255,255,0.22);
  }
  .win.light {
    background: #ffffff;
    box-shadow: 0 44px 100px -22px rgba(15,29,61,0.28), 0 0 0 1px rgba(15,29,61,0.1);
  }
`

const POPUP_RECT = { x: 1030, y: 120, w: 756, h: 840 }
const PAGE_RECT = { x: 304, y: 224, w: 1312, h: 820 }

const chrome = await launchBlankChrome()
const renderFrame = async (name, bg, body, { scrim = '', darkText = false } = {}) => {
  const htmlPath = path.join(TMP, `${name}.html`)
  const pngPath = path.join(TMP, `${name}.png`)
  writeFileSync(
    htmlPath,
    `<!doctype html><meta charset="utf-8"><style>${CSS}</style><body>
      <div class="bg ${scrim}" style="background-image:url('${srcUrl(bg)}')"></div>
      <div class="${darkText ? 'dark-wrap' : ''}">${body}</div>
    </body>`
  )
  const page = await chrome.openHtml(htmlPath, { width: 1920, height: 1080, scale: 1 })
  await page.screenshot(pngPath)
  await page.close()
  return pngPath
}

let fTitle
let fPopup
let fAutoProxy
let fPac
let fDashboard
let fEnd

try {
  fTitle = await renderFrame(
    'frame-title',
    'bg/hero.jpg',
    `<div class="copy" style="left:0;right:0;top:245px;display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 120px">
      <div style="width:124px;height:124px;border-radius:30px;background:rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:center;box-shadow:0 20px 50px rgba(4,12,42,0.5),0 0 0 1px rgba(255,255,255,0.22);margin-bottom:34px">
        <img src="${fileUrl(ICON128)}" alt="" style="width:88px;height:88px;display:block">
      </div>
      <h1 style="font-size:128px;letter-spacing:-3.2px">PACify</h1>
      <p style="font-size:36px;margin-top:22px;white-space:nowrap">Modern proxy, PAC script, and Auto-Proxy manager for Chrome.</p>
    </div>`,
    { scrim: 'scrim-top' }
  )

  fPopup = await renderFrame(
    'frame-popup',
    'bg/hero.jpg',
    `<div class="copy" style="left:110px;top:315px;width:820px">
      <h1 style="font-size:82px">Switch proxies,<br>one click away</h1>
      <p style="font-size:34px;margin-top:26px">Fast popup switcher with Quick Switch,<br>live status, and instant direct mode.</p>
    </div>
    <div class="win" style="left:${POPUP_RECT.x}px;top:${POPUP_RECT.y}px;width:${POPUP_RECT.w}px;height:${POPUP_RECT.h}px"></div>`,
    { scrim: 'scrim-left' }
  )

  fAutoProxy = await renderFrame(
    'frame-autoproxy',
    'bg/hero.jpg',
    `<div class="copy" style="left:96px;top:52px;width:1728px;text-align:center">
      <h1 style="font-size:66px">Route by domain, no PAC needed</h1>
      <p style="font-size:30px;margin-top:12px">Visual Auto-Proxy rules, subscriptions, and live URL pattern tester.</p>
    </div>
    <div class="win" style="left:${PAGE_RECT.x}px;top:${PAGE_RECT.y}px;width:${PAGE_RECT.w}px;height:${PAGE_RECT.h}px"></div>`,
    { scrim: 'scrim-top' }
  )

  fPac = await renderFrame(
    'frame-pac',
    'bg/light.jpg',
    `<div class="copy dark" style="left:96px;top:52px;width:1728px;text-align:center">
      <h1 style="font-size:66px">Built-in PAC script editor</h1>
      <p style="font-size:30px;margin-top:12px">Write FindProxyForURL scripts with syntax highlighting and live validation.</p>
    </div>
    <div class="win light" style="left:${PAGE_RECT.x}px;top:${PAGE_RECT.y}px;width:${PAGE_RECT.w}px;height:${PAGE_RECT.h}px"></div>`,
    { darkText: true }
  )

  fDashboard = await renderFrame(
    'frame-dashboard',
    'bg/light.jpg',
    `<div class="copy dark" style="left:96px;top:52px;width:1728px;text-align:center">
      <h1 style="font-size:66px">Import from SwitchyOmega &amp; FoxyProxy</h1>
      <p style="font-size:30px;margin-top:12px">Migrate profiles in seconds with encrypted local credentials.</p>
    </div>
    <div class="win light" style="left:${PAGE_RECT.x}px;top:${PAGE_RECT.y}px;width:${PAGE_RECT.w}px;height:${PAGE_RECT.h}px"></div>`,
    { darkText: true }
  )

  fEnd = await renderFrame(
    'frame-end',
    'bg/hero.jpg',
    `<div class="copy" style="left:0;right:0;top:255px;display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 120px">
      <div style="width:112px;height:112px;border-radius:28px;background:rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:center;box-shadow:0 20px 50px rgba(4,12,42,0.5),0 0 0 1px rgba(255,255,255,0.22);margin-bottom:30px">
        <img src="${fileUrl(ICON128)}" alt="" style="width:80px;height:80px;display:block">
      </div>
      <h1 style="font-size:116px;letter-spacing:-3px">PACify</h1>
      <p style="font-size:40px;margin-top:18px">Fast. Private. Open source.</p>
      <div style="margin-top:34px;padding:14px 32px;border-radius:999px;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.28);font-size:24px;font-weight:600;letter-spacing:0.2px;color:#e0f2fe">
        Available on the Chrome Web Store
      </div>
    </div>`,
    { scrim: 'scrim-top' }
  )
} finally {
  await chrome.close()
}

// 3. Build rounded-corner ImageMagick alpha masks
function buildMask(name, w, h, radius) {
  const out = path.join(TMP, `${name}.png`)
  runMagick([
    '-size',
    `${w}x${h}`,
    'xc:black',
    '-fill',
    'white',
    '-draw',
    `roundrectangle 0,0,${w - 1},${h - 1},${radius},${radius}`,
    out,
  ])
  return out
}

const maskPopup = buildMask('mask-popup', POPUP_RECT.w, POPUP_RECT.h, 24)
const maskPage = buildMask('mask-page', PAGE_RECT.w, PAGE_RECT.h, 24)

// 4. Composite each scene at 1920x1080 30fps
function makeStillScene(name, imgPath, secs) {
  const out = path.join(TMP, `${name}.mp4`)
  ff(
    '-loop',
    '1',
    '-framerate',
    '30',
    '-t',
    String(secs),
    '-i',
    imgPath,
    '-vf',
    'format=yuv420p',
    '-c:v',
    'libx264',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    out
  )
  return { out, secs }
}

function makeOverlayClipScene(name, bgPath, clipPath, rect, maskPath) {
  const secs = Math.max(2, probeDuration(clipPath) - 0.1)
  const out = path.join(TMP, `${name}.mp4`)
  ff(
    '-loop',
    '1',
    '-framerate',
    '30',
    '-t',
    secs.toFixed(3),
    '-i',
    bgPath,
    '-i',
    clipPath,
    '-loop',
    '1',
    '-framerate',
    '30',
    '-t',
    secs.toFixed(3),
    '-i',
    maskPath,
    '-filter_complex',
    `[1:v]fps=30,scale=${rect.w}:${rect.h}:flags=lanczos,format=rgba[c];[2:v]format=gray[m];[c][m]alphamerge[r];[0:v][r]overlay=${rect.x}:${rect.y}:shortest=1,format=yuv420p`,
    '-t',
    secs.toFixed(3),
    '-c:v',
    'libx264',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    out
  )
  return { out, secs }
}

function makeKenBurnsScene(name, bgPath, rawImgPath, rect, maskPath, secs) {
  const out = path.join(TMP, `${name}.mp4`)
  const frames = Math.round(secs * 30)
  ff(
    '-loop',
    '1',
    '-framerate',
    '30',
    '-t',
    String(secs),
    '-i',
    bgPath,
    '-loop',
    '1',
    '-framerate',
    '30',
    '-t',
    String(secs),
    '-i',
    rawImgPath,
    '-loop',
    '1',
    '-framerate',
    '30',
    '-t',
    String(secs),
    '-i',
    maskPath,
    '-filter_complex',
    `[1:v]zoompan=z='1+0.045*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${rect.w}x${rect.h}:fps=30,format=rgba[c];[2:v]format=gray[m];[c][m]alphamerge[r];[0:v][r]overlay=${rect.x}:${rect.y}:shortest=1,format=yuv420p`,
    '-t',
    String(secs),
    '-c:v',
    'libx264',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    out
  )
  return { out, secs }
}

const scenes = [
  makeStillScene('s0-title', fTitle, 3.0),
  makeOverlayClipScene('s1-popup', fPopup, clipPopupFile, POPUP_RECT, maskPopup),
  makeOverlayClipScene('s2-autoproxy', fAutoProxy, clipAutoProxyFile, PAGE_RECT, maskPage),
  makeKenBurnsScene(
    's3-pac',
    fPac,
    path.join(SRC, 'raw', 'options-pac-light.png'),
    PAGE_RECT,
    maskPage,
    4.2
  ),
  makeKenBurnsScene(
    's4-dashboard',
    fDashboard,
    path.join(SRC, 'raw', 'options-configs-light.png'),
    PAGE_RECT,
    maskPage,
    4.2
  ),
  makeStillScene('s5-end', fEnd, 3.0),
]

// 5. Chain all scenes with smooth 0.9s xfade crossfades
const XFADE = 0.9
const inputs = scenes.flatMap((s) => ['-i', s.out])
const filters = []
let lastTag = '[0:v]'
let timeline = scenes[0].secs

for (let i = 1; i < scenes.length; i++) {
  const nextTag = i === scenes.length - 1 ? '[vout]' : `[v${i}]`
  const offset = Math.max(0, timeline - XFADE)
  filters.push(
    `${lastTag}[${i}:v]xfade=transition=fade:duration=${XFADE}:offset=${offset.toFixed(3)}${nextTag}`
  )
  lastTag = nextTag
  timeline += scenes[i].secs - XFADE
}

const finalMp4 = path.join(OUT, 'pacify-promo.mp4')
ff(
  ...inputs,
  '-filter_complex',
  filters.join(';'),
  '-map',
  lastTag,
  '-c:v',
  'libx264',
  '-crf',
  '21',
  '-preset',
  'medium',
  '-pix_fmt',
  'yuv420p',
  '-movflags',
  '+faststart',
  finalMp4
)

const finalDur = probeDuration(finalMp4)
console.log(`Built promo video: ${finalMp4} (${finalDur.toFixed(2)}s)`)
