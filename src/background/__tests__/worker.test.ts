import { afterAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { createBackgroundWorker } from '@/background/worker'
import { DEFAULT_BADGE_COLOR, DEFAULT_BADGE_TEXT, DEFAULT_SETTINGS } from '@/constants/app'
import type { AppSettings, ProxyConfig } from '@/interfaces'
import { ChromeService } from '@/services/chrome'
import { SettingsWriter } from '@/services/SettingsWriter'
import { StorageService } from '@/services/StorageService'
import { getUserAgent } from '@/utils/userAgent'

function makeConfig(overrides: Partial<ProxyConfig> = {}): ProxyConfig {
  return {
    id: 'cfg-1',
    name: 'Work Proxy',
    color: '#2563eb',
    isActive: false,
    mode: 'fixed_servers',
    rules: {
      singleProxy: { scheme: 'http', host: '127.0.0.1', port: '8080' },
    },
    ...overrides,
  }
}

describe('MV3 background worker hardening', () => {
  let mockSettings: AppSettings
  let proxyState: { value: { mode: string }; levelOfControl: string }
  let alarmsStore: Map<string, { name: string; periodInMinutes?: number; scheduledTime: number }>
  let badgeCalls: Array<{ text?: string; color?: string }>
  let popupCalls: string[]
  let clearedAlarms: string[]
  let createdAlarms: Array<{ name: string; info: chrome.alarms.AlarmCreateInfo }>

  const originalChrome = globalThis.chrome

  let getSettingsSpy: ReturnType<typeof spyOn>
  let invalidateCacheSpy: ReturnType<typeof spyOn>
  let updateSettingsSpy: ReturnType<typeof spyOn>
  let saveSettingsSpy: ReturnType<typeof spyOn>
  let setProxySpy: ReturnType<typeof spyOn>
  let clearProxySpy: ReturnType<typeof spyOn>
  let getProxySpy: ReturnType<typeof spyOn>
  let openOptionsSpy: ReturnType<typeof spyOn>

  beforeEach(() => {
    mockSettings = { ...DEFAULT_SETTINGS, proxyConfigs: [] }
    proxyState = { value: { mode: 'direct' }, levelOfControl: 'controlled_by_this_extension' }
    alarmsStore = new Map()
    badgeCalls = []
    popupCalls = []
    clearedAlarms = []
    createdAlarms = []

    const makeEvent = () => {
      const listeners: Array<(...args: unknown[]) => unknown> = []
      return {
        listeners,
        addListener: (fn: (...args: unknown[]) => unknown) => {
          if (!listeners.includes(fn)) listeners.push(fn)
        },
        removeListener: (fn: (...args: unknown[]) => unknown) => {
          const i = listeners.indexOf(fn)
          if (i >= 0) listeners.splice(i, 1)
        },
        hasListener: (fn: (...args: unknown[]) => unknown) => listeners.includes(fn),
      }
    }

    // Install extended chrome APIs needed by the background worker
    globalThis.chrome = {
      ...originalChrome,
      runtime: {
        ...originalChrome.runtime,
        id: 'test-ext-id',
        getManifest: () => ({ version: '1.33.3' }) as chrome.runtime.Manifest,
        onMessage: makeEvent(),
        onStartup: makeEvent(),
        onInstalled: makeEvent(),
      },
      action: {
        onClicked: makeEvent(),
        setPopup: async ({ popup }: { popup: string }) => {
          popupCalls.push(popup)
        },
        setBadgeBackgroundColor: async ({ color }: { color: string }) => {
          badgeCalls.push({ color })
        },
        setBadgeText: async ({ text }: { text: string }) => {
          badgeCalls.push({ text })
        },
      },
      alarms: {
        onAlarm: makeEvent(),
        getAll: async () => [...alarmsStore.values()],
        clear: async (name: string) => {
          clearedAlarms.push(name)
          return alarmsStore.delete(name)
        },
        create: async (name: string, info: chrome.alarms.AlarmCreateInfo) => {
          createdAlarms.push({ name, info })
          alarmsStore.set(name, {
            name,
            periodInMinutes: info.periodInMinutes,
            scheduledTime: Date.now() + (info.periodInMinutes ?? 1) * 60_000,
          })
        },
      },
      proxy: {
        settings: {
          ...originalChrome.proxy.settings,
          onChange: makeEvent(),
        },
      },
      storage: {
        ...originalChrome.storage,
        onChanged: makeEvent(),
      },
      webRequest: {
        onAuthRequired: makeEvent(),
        onCompleted: makeEvent(),
        onErrorOccurred: makeEvent(),
      },
      permissions: {
        onAdded: makeEvent(),
        onRemoved: makeEvent(),
        contains: async () => true,
      },
    } as unknown as typeof chrome

    getSettingsSpy?.mockRestore()
    invalidateCacheSpy?.mockRestore()
    updateSettingsSpy?.mockRestore()
    saveSettingsSpy?.mockRestore()
    setProxySpy?.mockRestore()
    clearProxySpy?.mockRestore()
    getProxySpy?.mockRestore()
    openOptionsSpy?.mockRestore()

    getSettingsSpy = spyOn(StorageService, 'getSettings').mockImplementation(async () =>
      structuredClone(mockSettings)
    )
    invalidateCacheSpy = spyOn(StorageService, 'invalidateCache').mockImplementation(() => {})
    updateSettingsSpy = spyOn(SettingsWriter, 'updateSettings').mockImplementation(async (next) => {
      mockSettings = { ...mockSettings, ...next }
    })
    saveSettingsSpy = spyOn(SettingsWriter, 'saveSettings').mockImplementation(async (next) => {
      mockSettings = structuredClone(next)
    })
    setProxySpy = spyOn(ChromeService, 'setProxy').mockImplementation(async () => {})
    clearProxySpy = spyOn(ChromeService, 'clearProxy').mockImplementation(async () => {})
    getProxySpy = spyOn(ChromeService, 'getProxy').mockImplementation(
      async () => proxyState as Awaited<ReturnType<typeof ChromeService.getProxy>>
    )
    openOptionsSpy = spyOn(ChromeService, 'openOptionsPage').mockImplementation(() => {})
  })

  afterAll(() => {
    getSettingsSpy?.mockRestore()
    invalidateCacheSpy?.mockRestore()
    updateSettingsSpy?.mockRestore()
    saveSettingsSpy?.mockRestore()
    setProxySpy?.mockRestore()
    clearProxySpy?.mockRestore()
    getProxySpy?.mockRestore()
    openOptionsSpy?.mockRestore()
    globalThis.chrome = originalChrome
  })

  test('routine SW wake does NOT apply disableProxyOnStartup or touch Chrome proxy settings', async () => {
    const active = makeConfig({ id: 'p1', name: 'Office', isActive: true })
    mockSettings = {
      ...DEFAULT_SETTINGS,
      disableProxyOnStartup: true,
      autoReloadOnProxySwitch: true,
      activeScriptId: 'p1',
      proxyConfigs: [active],
    }
    proxyState = {
      value: { mode: 'fixed_servers' },
      levelOfControl: 'controlled_by_this_extension',
    }

    const worker = createBackgroundWorker()
    await worker.onWake()

    expect(setProxySpy).not.toHaveBeenCalled()
    expect(clearProxySpy).not.toHaveBeenCalled()
    expect(updateSettingsSpy).not.toHaveBeenCalled()
    expect(badgeCalls.at(-1)).toEqual({ text: 'OFFI' })
  })

  test('browser startup applies disableProxyOnStartup without reloading active tabs', async () => {
    const active = makeConfig({ id: 'p1', name: 'Office', isActive: true })
    mockSettings = {
      ...DEFAULT_SETTINGS,
      disableProxyOnStartup: true,
      autoReloadOnProxySwitch: true,
      activeScriptId: 'p1',
      proxyConfigs: [active],
    }

    const worker = createBackgroundWorker()
    await worker.handleBrowserStartup()

    expect(clearProxySpy).toHaveBeenCalledWith(false)
    expect(updateSettingsSpy).toHaveBeenCalledTimes(1)
    expect(mockSettings.activeScriptId).toBeNull()
    expect(mockSettings.proxyConfigs[0].isActive).toBe(false)
    expect(badgeCalls.at(-1)).toEqual({ text: DEFAULT_BADGE_TEXT })
  })

  test('reconcilePacRefreshAlarms preserves existing timers and only creates/clears deltas', async () => {
    const pacA = makeConfig({
      id: 'pac-a',
      mode: 'pac_script',
      pacScript: { url: 'https://example.com/a.pac', updateInterval: 30 },
    })
    const pacB = makeConfig({
      id: 'pac-b',
      mode: 'pac_script',
      pacScript: { url: 'https://example.com/b.pac', updateInterval: 60 },
    })
    const pacC = makeConfig({
      id: 'pac-c',
      mode: 'pac_script',
      pacScript: { url: 'https://example.com/c.pac', updateInterval: 15 },
    })
    mockSettings = { ...DEFAULT_SETTINGS, proxyConfigs: [pacA, pacB, pacC] }

    // pac-a already has the right period, pac-b has an outdated period, pac-stale is orphaned
    alarmsStore.set('pac-refresh-pac-a', {
      name: 'pac-refresh-pac-a',
      periodInMinutes: 30,
      scheduledTime: 12345,
    })
    alarmsStore.set('pac-refresh-pac-b', {
      name: 'pac-refresh-pac-b',
      periodInMinutes: 10,
      scheduledTime: 12345,
    })
    alarmsStore.set('pac-refresh-stale', {
      name: 'pac-refresh-stale',
      periodInMinutes: 30,
      scheduledTime: 12345,
    })

    const worker = createBackgroundWorker()
    await worker.reconcilePacRefreshAlarms()

    expect(clearedAlarms).toEqual(['pac-refresh-stale'])
    expect(createdAlarms).toEqual([
      { name: 'pac-refresh-pac-b', info: { periodInMinutes: 60 } },
      { name: 'pac-refresh-pac-c', info: { periodInMinutes: 15 } },
    ])
    // pac-a was untouched (timer preserved)
    expect(alarmsStore.get('pac-refresh-pac-a')?.scheduledTime).toBe(12345)
  })

  test('handleActionClick preserves "!" warning badge when Quick Switch has no scripts', async () => {
    mockSettings = {
      ...DEFAULT_SETTINGS,
      quickSwitchEnabled: true,
      proxyConfigs: [makeConfig({ id: 'p1', quickSwitch: false })],
    }

    const worker = createBackgroundWorker()
    await worker.handleActionClick()

    expect(clearProxySpy).toHaveBeenCalledTimes(1)
    expect(openOptionsSpy).toHaveBeenCalledTimes(1)
    // Last badge write must be '!' / orange — NOT overwritten by 'OFF'
    expect(badgeCalls.slice(-2)).toEqual([{ color: '#FFA500' }, { text: '!' }])

    // Even if proxy.settings.onChange triggers a badge sync right after, '!' sticks
    badgeCalls.length = 0
    await worker.requestBadgeSync()
    expect(badgeCalls).toEqual([{ color: '#FFA500' }, { text: '!' }])
  })

  test('preserves active direct-mode profile badge instead of overwriting with OFF', async () => {
    const directProfile = makeConfig({
      id: 'direct-1',
      name: 'Direct Work',
      badgeLabel: 'DIR',
      color: '#10b981',
      mode: 'direct',
      isActive: true,
      rules: undefined,
    })
    mockSettings = {
      ...DEFAULT_SETTINGS,
      activeScriptId: 'direct-1',
      proxyConfigs: [directProfile],
    }
    proxyState = { value: { mode: 'direct' }, levelOfControl: 'controlled_by_this_extension' }

    const worker = createBackgroundWorker()
    await worker.requestBadgeSync()

    expect(badgeCalls).toEqual([{ color: '#10b981' }, { text: 'DIR' }])
  })

  test('shows OFF badge when proxy is controlled by another extension', async () => {
    const active = makeConfig({ id: 'p1', name: 'Office', isActive: true })
    mockSettings = {
      ...DEFAULT_SETTINGS,
      activeScriptId: 'p1',
      proxyConfigs: [active],
    }
    proxyState = {
      value: { mode: 'fixed_servers' },
      levelOfControl: 'controlled_by_other_extensions',
    }

    const worker = createBackgroundWorker()
    await worker.requestBadgeSync()

    expect(badgeCalls).toEqual([{ color: DEFAULT_BADGE_COLOR }, { text: DEFAULT_BADGE_TEXT }])
  })

  test('serializes concurrent badge updates via single-flight coalesced queue', async () => {
    const order: string[] = []
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((r) => {
      releaseFirst = r
    })
    let calls = 0

    chrome.action.setBadgeBackgroundColor = async () => {
      calls++
      if (calls === 1) await firstGate
    }
    chrome.action.setBadgeText = (async ({ text }: chrome.action.BadgeTextDetails) => {
      if (text !== undefined) order.push(text)
    }) as unknown as typeof chrome.action.setBadgeText

    const worker = createBackgroundWorker()
    const p1 = worker.updateBadge('ONE', '#111')
    const p2 = worker.updateBadge('TWO', '#222')
    const p3 = worker.updateBadge('TRE', '#333')

    releaseFirst()
    await Promise.all([p1, p2, p3])

    // First ran to completion; TWO was coalesced away by TRE; TRE landed last
    expect(order).toEqual(['ONE', 'TRE'])
  })

  test('registers listeners synchronously at top-level and prunes authAttempts on completion', async () => {
    const worker = createBackgroundWorker()
    worker.registerListeners()

    expect(
      (chrome.webRequest.onAuthRequired as unknown as { listeners: unknown[] }).listeners.length
    ).toBe(1)
    expect(
      (chrome.webRequest.onCompleted as unknown as { listeners: unknown[] }).listeners.length
    ).toBe(1)
    expect(
      (chrome.proxy.settings.onChange as unknown as { listeners: unknown[] }).listeners.length
    ).toBe(1)
    expect((chrome.storage.onChanged as unknown as { listeners: unknown[] }).listeners.length).toBe(
      1
    )

    // First auth challenge records requestId
    const responses: chrome.webRequest.BlockingResponse[] = []
    worker.handleAuthRequired(
      {
        requestId: 'req-42',
        isProxy: true,
        challenger: { host: 'proxy.test', port: 8080 },
      } as chrome.webRequest.OnAuthRequiredDetails,
      (res) => responses.push(res)
    )
    expect(worker.getAuthAttemptsSize()).toBe(1)

    // Completion prunes the map entry
    worker.clearAuthAttempt({ requestId: 'req-42' })
    expect(worker.getAuthAttemptsSize()).toBe(0)
  })

  test('ChromeService.reloadActiveTab skips non-http(s) tabs and reloads http(s) tabs', async () => {
    const reloaded: number[] = []
    let tabsToReturn: chrome.tabs.Tab[] = []
    chrome.tabs.query = (async () => tabsToReturn) as unknown as typeof chrome.tabs.query
    chrome.tabs.reload = (async (id?: number) => {
      if (id !== undefined) reloaded.push(id)
    }) as unknown as typeof chrome.tabs.reload

    tabsToReturn = [{ id: 1, url: 'chrome://extensions' } as chrome.tabs.Tab]
    await ChromeService.reloadActiveTab()
    expect(reloaded).toEqual([])

    tabsToReturn = [{ id: 2, url: 'chrome-extension://abc/options.html' } as chrome.tabs.Tab]
    await ChromeService.reloadActiveTab()
    expect(reloaded).toEqual([])

    tabsToReturn = [{ id: 3, url: 'https://example.com/' } as chrome.tabs.Tab]
    await ChromeService.reloadActiveTab()
    expect(reloaded).toEqual([3])
  })

  test('getUserAgent derives version from chrome.runtime.getManifest()', () => {
    expect(getUserAgent()).toBe('PACify/1.33.3')
  })
})
