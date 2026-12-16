// Captures raw 2x DPR UI screenshots of the built PACify extension (dist/)
// into store-listing/source/raw/ for Chrome Web Store marketing assets.
// Usage: node scripts/store-screenshots.mjs [outDir]

import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { launchFixture, sleep } from './store-fixture.mjs'

const OUT = path.resolve(process.argv[2] || 'store-listing/source/raw')
mkdirSync(OUT, { recursive: true })

const fixture = await launchFixture()

try {
  // 1. Popup in light & dark themes (fitted tightly to rendered popup height)
  for (const theme of ['light', 'dark']) {
    const page = await fixture.openPopup({ theme, width: 384, height: 540, scale: 2 })
    await page.waitFor(`document.querySelectorAll('[data-testid="popup-proxy-row"]').length >= 4`)
    await sleep(250)

    const contentHeight = await page.eval(`(() => {
      const root = document.querySelector('#app > div');
      return root ? Math.ceil(root.getBoundingClientRect().height) : 460;
    })()`)
    const clampedHeight = Math.max(360, Math.min(540, contentHeight))
    await page.setViewport(384, clampedHeight, 2)
    await sleep(150)

    await page.screenshot(path.join(OUT, `popup-${theme}.png`))
    await page.close()
  }

  // 2. Options: Proxy Configurations dashboard (light & dark)
  for (const theme of ['light', 'dark']) {
    await fixture.setActiveTab('proxy-configs')
    const page = await fixture.openOptions({ theme, width: 1280, height: 800, scale: 2 })
    await page.waitFor(
      `Boolean(document.querySelector('[data-testid="proxy-item-Corp Auto-Proxy"]'))`
    )
    await sleep(300)
    await page.screenshot(path.join(OUT, `options-configs-${theme}.png`))
    await page.close()
  }

  // 3. Options: Auto-Proxy modal open (dark theme) showing visual domain routing rules
  {
    await fixture.setActiveTab('proxy-configs')
    const page = await fixture.openOptions({ theme: 'dark', width: 1280, height: 800, scale: 2 })
    await page.waitFor(
      `Boolean(document.querySelector('[data-testid="proxy-item-Corp Auto-Proxy"]'))`
    )
    await page.click('[data-testid="proxy-item-Corp Auto-Proxy"] button[aria-label*="Edit"]')
    await page.waitFor(`Boolean(document.querySelector('#auto-proxy-title'))`)
    await page.waitFor(`document.body.innerText.includes('*.internal.acme.dev')`)
    await sleep(450)
    await page.screenshot(path.join(OUT, 'options-autoproxy-dark.png'))
    await page.close()
  }

  // 4. Options: PAC Script editor modal open (light theme) showing CodeMirror syntax highlighting
  {
    await fixture.setActiveTab('proxy-configs')
    const page = await fixture.openOptions({ theme: 'light', width: 1280, height: 800, scale: 2 })
    await page.waitFor(
      `Boolean(document.querySelector('[data-testid="proxy-item-Tokyo PAC Script"]'))`
    )
    await page.click('[data-testid="proxy-item-Tokyo PAC Script"] button[aria-label*="Edit"]')
    await page.waitFor(`Boolean(document.querySelector('.cm-editor .cm-content'))`)
    await page.waitFor(
      `document.querySelector('.cm-content').textContent.includes('FindProxyForURL')`
    )
    await sleep(450)
    // Scroll the modal body so the PAC Script source switcher, CodeMirror editor,
    // and valid indicator are framed cleanly with no clipped text at the top edge
    await page.eval(`(() => {
      const editor = document.querySelector('.cm-editor');
      const scrollParent = editor?.closest('[class*="overflow-y-auto"]');
      if (scrollParent) scrollParent.scrollTop = scrollParent.scrollHeight;
    })()`)
    await sleep(250)
    await page.screenshot(path.join(OUT, 'options-pac-light.png'))
    await page.close()
  }

  // 5. Options: Settings & Import/Export view (light theme)
  {
    await fixture.setActiveTab('settings')
    const page = await fixture.openOptions({ theme: 'light', width: 1280, height: 800, scale: 2 })
    // Ensure the Settings tab panel is active and visible
    await page.eval(`(() => {
      const tab = [...document.querySelectorAll('[role="tab"]')].find((el) =>
        el.textContent?.trim().toLowerCase().includes('settings')
      );
      if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click();
    })()`)
    await page.waitFor(`(() => {
      const el = document.querySelector('[data-testid="import-btn"]');
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    })()`)
    await sleep(300)
    // Scroll slightly so Data Management (Backup, Restore, Import & Export) is prominently visible
    await page.eval(`(() => {
      const importBtn = document.querySelector('[data-testid="import-btn"]');
      if (importBtn) importBtn.scrollIntoView({ block: 'center', behavior: 'instant' });
    })()`)
    await sleep(250)
    await page.screenshot(path.join(OUT, 'options-settings-light.png'))

    // Also capture the Import modal showing SwitchyOmega & FoxyProxy migration options
    await page.click('[data-testid="import-btn"]')
    await page.waitFor(`document.body.innerText.includes('SwitchyOmega')`)
    await sleep(400)
    await page.screenshot(path.join(OUT, 'options-import-light.png'))
    await page.close()
  }

  console.log('Captured raw store screenshots in', OUT)
} finally {
  await fixture.close()
}
