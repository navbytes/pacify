// Composes Chrome Web Store screenshots (1280x800) and promotional tiles
// (440x280 small tile, 1400x560 marquee) by rendering HTML/CSS layouts over
// PACify's backdrops in headless Chrome, then stripping alpha to PNG24 via
// ImageMagick (`magick` or `convert`).
//
// Usage: node scripts/store-compose.mjs

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchBlankChrome, runMagick } from './store-fixture.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(ROOT, 'store-listing', 'source')
const OUT = path.join(ROOT, 'store-listing', 'assets')
const ICON128 = path.join(ROOT, 'icons', 'icon128.png')

mkdirSync(path.join(OUT, 'screenshots'), { recursive: true })
mkdirSync(path.join(OUT, 'promo'), { recursive: true })

const fileUrl = (p) => `file://${p}`
const srcUrl = (rel) => fileUrl(path.join(SRC, rel))

const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

function doc(w, h, inner) {
  return `<!doctype html>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${w}px;
    height: ${h}px;
    overflow: hidden;
    position: relative;
    font-family: ${FONT};
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  .bg {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center;
  }
  .scrim-left::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, rgba(8, 20, 56, 0.56) 0%, rgba(8, 20, 56, 0.24) 48%, rgba(8, 20, 56, 0.04) 100%);
  }
  .scrim-top::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(6, 16, 48, 0.52) 0%, rgba(6, 16, 48, 0.12) 45%, rgba(6, 16, 48, 0.02) 100%);
  }
  .copy {
    position: absolute;
    z-index: 2;
    color: #ffffff;
    text-shadow: 0 2px 24px rgba(6, 16, 48, 0.45);
  }
  .copy.dark-text {
    color: #0f1d3d;
    text-shadow: none;
  }
  h1 {
    font-size: 52px;
    line-height: 1.08;
    font-weight: 800;
    letter-spacing: -1.4px;
  }
  .sub {
    font-size: 22px;
    line-height: 1.4;
    font-weight: 500;
    margin-top: 16px;
    color: rgba(241, 245, 255, 0.94);
    text-shadow: 0 1px 14px rgba(6, 16, 48, 0.45);
  }
  .copy.dark-text .sub {
    color: #334155;
    text-shadow: none;
  }
  .card {
    position: absolute;
    z-index: 3;
    border-radius: 18px;
    overflow: hidden;
    box-shadow:
      0 36px 84px -18px rgba(4, 12, 42, 0.62),
      0 12px 28px -8px rgba(4, 12, 42, 0.35),
      0 0 0 1px rgba(255, 255, 255, 0.22);
  }
  .card.light-frame {
    box-shadow:
      0 32px 72px -18px rgba(15, 29, 61, 0.26),
      0 10px 24px -8px rgba(15, 29, 61, 0.14),
      0 0 0 1px rgba(15, 29, 61, 0.1);
  }
  .card img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  }
</style>
${inner}`
}

// 5 Chrome Web Store screenshots (1280x800)
const SCREENSHOTS = [
  {
    name: '01-popup',
    bg: 'bg/hero.jpg',
    raw: 'raw/popup-light.png',
    kind: 'popup',
    darkText: false,
    headline: ['Switch proxies,', 'one click away'],
    sub: 'Fast popup switcher with Quick Switch, live status, and instant direct mode.',
  },
  {
    name: '02-autoproxy',
    bg: 'bg/hero.jpg',
    raw: 'raw/options-autoproxy-dark.png',
    kind: 'page',
    darkText: false,
    headline: ['Route by domain,', 'no PAC needed'],
    sub: 'Visual Auto-Proxy rules, subscriptions, and live URL pattern tester.',
  },
  {
    name: '03-pac-editor',
    bg: 'bg/light.jpg',
    raw: 'raw/options-pac-light.png',
    kind: 'page',
    darkText: true,
    headline: ['Built-in PAC', 'script editor'],
    sub: 'Write FindProxyForURL scripts with syntax highlighting and live validation.',
  },
  {
    name: '04-dark-popup',
    bg: 'bg/hero.jpg',
    raw: 'raw/popup-dark.png',
    kind: 'popup',
    darkText: false,
    headline: ['Private, encrypted,', 'dark-mode ready'],
    sub: 'Proxy credentials stay encrypted locally—never synced in plaintext.',
  },
  {
    name: '05-dashboard',
    bg: 'bg/light.jpg',
    raw: 'raw/options-configs-light.png',
    kind: 'page',
    darkText: true,
    headline: ['Import from SwitchyOmega', '& FoxyProxy'],
    sub: 'Migrate existing profiles in seconds with full backup and restore.',
  },
]

function buildScreenshotHtml(s) {
  if (s.kind === 'popup') {
    return doc(
      1280,
      800,
      `
      <div class="bg scrim-left" style="background-image:url('${srcUrl(s.bg)}')"></div>
      <div class="copy" style="left:68px;top:210px;width:525px">
        <h1>${s.headline[0]}<br>${s.headline[1]}</h1>
        <p class="sub">${s.sub}</p>
      </div>
      <div class="card" style="left:656px;top:94px;width:552px;height:612px">
        <img src="${srcUrl(s.raw)}" alt="">
      </div>`
    )
  }

  const scrimClass = s.darkText ? '' : ' scrim-top'
  const frameClass = s.darkText ? ' light-frame' : ''
  return doc(
    1280,
    800,
    `
    <div class="bg${scrimClass}" style="background-image:url('${srcUrl(s.bg)}')"></div>
    <div class="copy${s.darkText ? ' dark-text' : ''}" style="left:64px;top:40px;width:1152px;text-align:center">
      <h1 style="font-size:44px;letter-spacing:-1.2px">${s.headline[0]} ${s.headline[1]}</h1>
      <p class="sub" style="font-size:21px;margin-top:10px">${s.sub}</p>
    </div>
    <div class="card${frameClass}" style="left:176px;top:186px;width:928px;height:580px">
      <img src="${srcUrl(s.raw)}" alt="">
    </div>`
  )
}

const PROMOS = [
  {
    name: 'small-tile-440x280',
    w: 440,
    h: 280,
    html: doc(
      440,
      280,
      `
      <div class="bg" style="background-image:url('${srcUrl('bg/hero.jpg')}');background-position:center 72%"></div>
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 42%, rgba(8,20,56,0.38), rgba(8,20,56,0.12) 72%)"></div>
      <div class="copy" style="left:0;right:0;top:40px;display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 24px">
        <div style="width:74px;height:74px;border-radius:18px;background:rgba(255,255,255,0.12);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;box-shadow:0 12px 28px rgba(4,12,42,0.45),0 0 0 1px rgba(255,255,255,0.22);margin-bottom:14px">
          <img src="${fileUrl(ICON128)}" alt="" style="width:54px;height:54px;display:block">
        </div>
        <div style="font-size:40px;font-weight:800;letter-spacing:-1.2px;line-height:1.05">PACify</div>
        <div style="font-size:16px;font-weight:500;margin-top:8px;color:rgba(232,242,255,0.92)">Modern proxy &amp; PAC manager</div>
      </div>`
    ),
  },
  {
    name: 'marquee-1400x560',
    w: 1400,
    h: 560,
    html: doc(
      1400,
      560,
      `
      <div class="bg scrim-left" style="background-image:url('${srcUrl('bg/hero.jpg')}');background-position:center 68%"></div>
      <div class="copy" style="left:82px;top:118px;width:640px">
        <div style="display:flex;align-items:center;gap:18px;margin-bottom:22px">
          <div style="width:72px;height:72px;border-radius:18px;background:rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:center;box-shadow:0 12px 28px rgba(4,12,42,0.42),0 0 0 1px rgba(255,255,255,0.22)">
            <img src="${fileUrl(ICON128)}" alt="" style="width:52px;height:52px;display:block">
          </div>
          <span style="font-size:66px;font-weight:800;letter-spacing:-2px;line-height:1">PACify</span>
        </div>
        <p class="sub" style="font-size:26px;line-height:1.36;margin-top:0">Modern proxy, PAC script, and<br>Auto-Proxy manager for Chrome.</p>
        <p style="font-size:17px;font-weight:500;margin-top:16px;color:rgba(191,219,254,0.92);letter-spacing:0.1px;white-space:nowrap">Quick Switch · Encrypted credentials · SwitchyOmega &amp; FoxyProxy</p>
      </div>
      <div class="card" style="left:756px;top:52px;width:338px;height:375px;transform:rotate(-3.5deg);z-index:2">
        <img src="${srcUrl('raw/popup-dark.png')}" alt="">
      </div>
      <div class="card" style="left:992px;top:128px;width:338px;height:375px;transform:rotate(3deg);z-index:3">
        <img src="${srcUrl('raw/popup-light.png')}" alt="">
      </div>`
    ),
  },
]

// Verify required raw shots exist before composing
for (const req of [
  'bg/hero.jpg',
  'bg/light.jpg',
  'raw/popup-light.png',
  'raw/popup-dark.png',
  'raw/options-autoproxy-dark.png',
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

const chrome = await launchBlankChrome()
const tmpHtml = path.join(os.tmpdir(), 'pacify-store-compose.html')

try {
  const render = async (html, w, h, outFile) => {
    writeFileSync(tmpHtml, html)
    const page = await chrome.openHtml(tmpHtml, { width: w, height: h, scale: 1 })
    await page.screenshot(outFile)
    await page.close()
    // Chrome Web Store requires 24-bit PNG without an alpha channel
    runMagick([outFile, '-alpha', 'off', `PNG24:${outFile}`])
  }

  for (const s of SCREENSHOTS) {
    const outFile = path.join(OUT, 'screenshots', `${s.name}.png`)
    await render(buildScreenshotHtml(s), 1280, 800, outFile)
  }

  for (const p of PROMOS) {
    const outFile = path.join(OUT, 'promo', `${p.name}.png`)
    await render(p.html, p.w, p.h, outFile)
  }

  console.log('Composed Chrome Web Store assets in', OUT)
} finally {
  await chrome.close()
}
