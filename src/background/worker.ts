import {
  DEFAULT_BADGE_COLOR,
  DEFAULT_BADGE_TEXT,
  POPUP_DISABLED,
  POPUP_ENABLED,
} from '@/constants/app'
import type {
  AppSettings,
  BackgroundMessage,
  BackgroundMessageType,
  FetchPacMessage,
  FetchSubscriptionMessage,
  ProxyConfig,
  RefreshSubscriptionMessage,
  SetProxyMessage,
} from '@/interfaces'
import type { AutoProxySubscription, SubscriptionFormat } from '@/interfaces/settings'
import { SettingsWriter } from '@/services'
import { ChromeService } from '@/services/chrome'
import { diagnosticsService } from '@/services/DiagnosticsService'
import { logger } from '@/services/LoggerService'
import { PACScriptGenerator } from '@/services/PACScriptGenerator'
import { StorageService } from '@/services/StorageService'
import { SubscriptionParser } from '@/services/SubscriptionParser'
import { parseProxyError } from '@/utils/errorHandling'
import { assertTextResponse } from '@/utils/httpContent'
import { selectActiveProxyCredentials } from '@/utils/proxyAuth'
import { getUserAgent } from '@/utils/userAgent'

/**
 * Reject remote PAC scripts larger than this to prevent memory-exhaustion DoS.
 */
const MAX_PAC_SCRIPT_BYTES = 10 * 1024 * 1024

/**
 * Stale auth attempt entries older than this are pruned even if Chrome never
 * emits onCompleted/onErrorOccurred for a cancelled request.
 */
const AUTH_ATTEMPT_TTL_MS = 60_000
const AUTH_ATTEMPTS_MAX_ENTRIES = 500

/**
 * Initialization retry configuration
 */
const INIT_MAX_RETRIES = 3
const INIT_BASE_DELAY = 5000 // 5 seconds

interface QueuedMessage {
  message: BackgroundMessage
  sender: chrome.runtime.MessageSender
  sendResponse: (response?: unknown) => void
}

type BadgeTask = { kind: 'explicit'; text: string; color: string } | { kind: 'sync' }

interface AuthAttemptEntry {
  count: number
  timestamp: number
}

export interface BackgroundWorker {
  registerListeners: () => void
  onWake: () => Promise<void>
  handleBrowserStartup: () => Promise<void>
  handleInstalled: (details: chrome.runtime.InstalledDetails) => Promise<void>
  handleActionClick: () => Promise<void>
  handleAlarm: (alarm: chrome.alarms.Alarm) => Promise<void>
  handleAuthRequired: (
    details: chrome.webRequest.OnAuthRequiredDetails,
    callback?: (response: chrome.webRequest.BlockingResponse) => void
  ) => chrome.webRequest.BlockingResponse | undefined
  clearAuthAttempt: (details: { requestId: string }) => void
  reconcilePacRefreshAlarms: () => Promise<void>
  reconcileSubscriptionRefreshAlarms: () => Promise<void>
  updateBadge: (text?: string, color?: string) => Promise<void>
  requestBadgeSync: () => Promise<void>
  getAuthAttemptsSize: () => number
}

/**
 * Creates an isolated background service worker controller.
 * Exported as a factory so unit tests can instantiate clean workers without
 * leaking module-level state or listeners across tests.
 */
export function createBackgroundWorker(): BackgroundWorker {
  let isInitialized = false
  let listenersRegistered = false
  let initRetryCount = 0
  let quickSwitchWarningActive = false

  const messageQueue: QueuedMessage[] = []

  // Single-flight coalesced badge queue (modeled on cookie's background worker).
  // Ensures slow chrome.action calls never land out of order and overwrite newer state.
  let badgeRunning = false
  let pendingBadgeTask: BadgeTask | null = null
  let badgeWaiters: Array<() => void> = []

  // Track auth attempts per request so a wrong stored credential doesn't loop
  // forever — after the first rejection we defer to the browser's native dialog.
  const authAttempts = new Map<string, AuthAttemptEntry>()

  function pruneStaleAuthAttempts(now = Date.now()): void {
    for (const [requestId, entry] of authAttempts) {
      if (now - entry.timestamp > AUTH_ATTEMPT_TTL_MS) {
        authAttempts.delete(requestId)
      }
    }
    if (authAttempts.size > AUTH_ATTEMPTS_MAX_ENTRIES) {
      const overflow = authAttempts.size - AUTH_ATTEMPTS_MAX_ENTRIES
      let removed = 0
      for (const requestId of authAttempts.keys()) {
        authAttempts.delete(requestId)
        removed++
        if (removed >= overflow) break
      }
    }
  }

  function clearAuthAttempt(details: { requestId: string }): void {
    authAttempts.delete(details.requestId)
  }

  async function writeBadge(text = 'N/A', color = DEFAULT_BADGE_COLOR): Promise<void> {
    try {
      await chrome.action.setBadgeBackgroundColor({ color })
      await chrome.action.setBadgeText({
        text: text.slice(0, 4).toUpperCase(),
      })
    } catch (error) {
      logger.error('Error updating badge:', error)
    }
  }

  async function computeBadgeFromState(): Promise<{ text: string; color: string }> {
    const settings = await safeGetSettings()

    if (quickSwitchWarningActive) {
      const quickScripts = settings?.proxyConfigs.filter((s) => s.quickSwitch) ?? []
      if (settings?.quickSwitchEnabled && quickScripts.length === 0) {
        return { text: '!', color: '#FFA500' }
      }
      quickSwitchWarningActive = false
    }

    const proxyConfig = await ChromeService.getProxy()
    const levelOfControl = proxyConfig.levelOfControl
    if (
      levelOfControl === 'controlled_by_other_extensions' ||
      levelOfControl === 'not_controllable'
    ) {
      return { text: DEFAULT_BADGE_TEXT, color: DEFAULT_BADGE_COLOR }
    }

    const activeScript = findActiveScript(settings)
    const chromeMode = (proxyConfig.value as { mode?: string } | undefined)?.mode

    if (activeScript) {
      // Preserve an active `direct`-mode profile badge instead of clobbering it with OFF.
      if (activeScript.mode === 'direct') {
        if (chromeMode === 'direct') {
          return {
            text: activeScript.badgeLabel || activeScript.name,
            color: activeScript.color,
          }
        }
      } else if (chromeMode !== 'direct') {
        return {
          text: activeScript.badgeLabel || activeScript.name,
          color: activeScript.color,
        }
      }
    }

    return { text: DEFAULT_BADGE_TEXT, color: DEFAULT_BADGE_COLOR }
  }

  function enqueueBadgeTask(task: BadgeTask): Promise<void> {
    return new Promise<void>((resolve) => {
      badgeWaiters.push(resolve)
      if (badgeRunning) {
        // Coalesce pending work: the latest desired state supersedes stale updates.
        pendingBadgeTask = task
        return
      }
      void drainBadgeQueue(task)
    })
  }

  async function drainBadgeQueue(initialTask: BadgeTask): Promise<void> {
    badgeRunning = true
    let currentTask: BadgeTask | null = initialTask

    try {
      while (currentTask) {
        const task = currentTask
        currentTask = null
        try {
          if (task.kind === 'explicit') {
            await writeBadge(task.text, task.color)
          } else {
            const { text, color } = await computeBadgeFromState()
            await writeBadge(text, color)
          }
        } catch (error) {
          logger.error('Error processing badge update:', error)
        }

        if (pendingBadgeTask) {
          currentTask = pendingBadgeTask
          pendingBadgeTask = null
        }
      }
    } finally {
      badgeRunning = false
      const waiters = badgeWaiters
      badgeWaiters = []
      for (const resolve of waiters) resolve()
    }
  }

  function updateBadge(text = 'N/A', color = DEFAULT_BADGE_COLOR): Promise<void> {
    return enqueueBadgeTask({ kind: 'explicit', text, color })
  }

  function requestBadgeSync(): Promise<void> {
    return enqueueBadgeTask({ kind: 'sync' })
  }

  function findActiveScript(settings: AppSettings | null): ProxyConfig | undefined {
    if (!settings) return undefined
    return settings.proxyConfigs.find(
      (script) =>
        script.isActive || (settings.activeScriptId && script.id === settings.activeScriptId)
    )
  }

  async function safeGetSettings(): Promise<AppSettings | null> {
    try {
      return await StorageService.getSettings()
    } catch (error) {
      logger.error('Error fetching settings:', error)
      return null
    }
  }

  async function safeSetPopup(popup: string): Promise<void> {
    try {
      await chrome.action.setPopup({ popup })
    } catch (error) {
      logger.error('Error setting popup:', error)
    }
  }

  async function updateQuickAction(): Promise<void> {
    const settings = await safeGetSettings()
    if (!settings) return

    const popup = settings.quickSwitchEnabled ? POPUP_DISABLED : POPUP_ENABLED
    await safeSetPopup(popup)
  }

  /**
   * Fetch a remote PAC script with a manifest-derived non-browser User-Agent
   * and a timeout. Centralized so the modal (via FETCH_PAC) and the auto-refresh
   * alarm share the same hardened request.
   */
  async function fetchPacScript(url: string): Promise<string> {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(15_000),
      headers: { 'User-Agent': getUserAgent() },
    })
    if (!response.ok) {
      throw new Error(`Failed to fetch PAC script: HTTP ${response.status}`)
    }
    // Reject oversized (declared) or binary payloads to prevent memory-exhaustion
    // DoS from a malicious or misconfigured PAC URL.
    assertTextResponse(response, 'PAC script')
    const text = await response.text()
    if (text.length > MAX_PAC_SCRIPT_BYTES) {
      throw new Error('PAC script is too large (over 10 MB).')
    }
    return text
  }

  async function setProxySettings(
    proxy: ProxyConfig,
    options: { autoReload?: boolean } = {}
  ): Promise<void> {
    try {
      quickSwitchWarningActive = false
      const settings = await safeGetSettings()
      const autoReload = options.autoReload ?? settings?.autoReloadOnProxySwitch ?? true

      // Check if this is an Auto-Proxy config and generate PAC script if needed
      let proxyToApply = proxy
      if (proxy.autoProxy && settings) {
        const generatedPAC = PACScriptGenerator.generate(proxy.autoProxy, settings.proxyConfigs)
        proxyToApply = {
          ...proxy,
          pacScript: { data: generatedPAC },
          mode: 'pac_script',
        }
        logger.info('Generated PAC script for Auto-Proxy config:', proxy.name)
      }

      await ChromeService.setProxy(proxyToApply, autoReload)
      const { name, color, badgeLabel } = proxy
      await updateBadge(badgeLabel || name, color)

      await diagnosticsService.logInfo(
        'PROXY_ACTIVATED',
        `Proxy "${proxy.name}" activated successfully`,
        {
          proxyName: proxy.name,
          proxyId: proxy.id,
          details: `Mode: ${proxy.mode}${proxy.autoProxy ? ' (Auto-Proxy)' : ''}`,
        }
      )
    } catch (error) {
      logger.error('Error setting proxy:', error)

      const { fallback } = parseProxyError(error)

      await diagnosticsService.logError('PROXY_SET_FAILED', fallback, {
        proxyName: proxy.name,
        proxyId: proxy.id,
        details: error instanceof Error ? error.stack : String(error),
      })

      throw error
    }
  }

  async function clearProxySettings(
    options: { autoReload?: boolean; skipBadgeUpdate?: boolean } = {}
  ): Promise<void> {
    try {
      const settings = await safeGetSettings()
      const autoReload = options.autoReload ?? settings?.autoReloadOnProxySwitch ?? true

      await ChromeService.clearProxy(autoReload)
      if (!options.skipBadgeUpdate) {
        await updateBadge(DEFAULT_BADGE_TEXT, DEFAULT_BADGE_COLOR)
      }

      await diagnosticsService.logInfo(
        'PROXY_DEACTIVATED',
        'Proxy deactivated - using direct connection',
        {}
      )
    } catch (error) {
      logger.error('Error clearing proxy:', error)

      const { fallback } = parseProxyError(error)

      await diagnosticsService.logError('PROXY_CLEAR_FAILED', fallback, {
        details: error instanceof Error ? error.stack : String(error),
      })
    }
  }

  /**
   * Reconciles PAC refresh alarms without resetting existing timers whose
   * interval has not changed.
   */
  async function reconcilePacRefreshAlarms(): Promise<void> {
    try {
      const settings = await safeGetSettings()
      if (!settings) return

      const desired = new Map<string, number>()
      for (const config of settings.proxyConfigs) {
        if (
          config.id &&
          config.mode === 'pac_script' &&
          config.pacScript?.url &&
          config.pacScript.updateInterval &&
          config.pacScript.updateInterval > 0
        ) {
          desired.set(`pac-refresh-${config.id}`, config.pacScript.updateInterval)
        }
      }

      const existing = await chrome.alarms.getAll()
      const existingMap = new Map<string, chrome.alarms.Alarm>()
      for (const alarm of existing) {
        if (alarm.name.startsWith('pac-refresh-')) {
          existingMap.set(alarm.name, alarm)
          if (!desired.has(alarm.name)) {
            await chrome.alarms.clear(alarm.name)
          }
        }
      }

      for (const [alarmName, periodInMinutes] of desired) {
        const current = existingMap.get(alarmName)
        if (!current || current.periodInMinutes !== periodInMinutes) {
          await chrome.alarms.create(alarmName, { periodInMinutes })
        }
      }
    } catch (error) {
      logger.error('Error reconciling PAC refresh alarms:', error)
    }
  }

  /**
   * Reconciles subscription refresh alarms without resetting existing timers
   * whose interval has not changed.
   */
  async function reconcileSubscriptionRefreshAlarms(): Promise<void> {
    try {
      const settings = await safeGetSettings()
      if (!settings) return

      const desired = new Map<string, number>()
      for (const config of settings.proxyConfigs) {
        if (!config.id || !config.autoProxy?.subscriptions) continue
        for (const sub of config.autoProxy.subscriptions) {
          if (sub.enabled && sub.updateInterval > 0) {
            desired.set(`sub-refresh-${config.id}__${sub.id}`, sub.updateInterval)
          }
        }
      }

      const existing = await chrome.alarms.getAll()
      const existingMap = new Map<string, chrome.alarms.Alarm>()
      for (const alarm of existing) {
        if (alarm.name.startsWith('sub-refresh-')) {
          existingMap.set(alarm.name, alarm)
          if (!desired.has(alarm.name)) {
            await chrome.alarms.clear(alarm.name)
          }
        }
      }

      for (const [alarmName, periodInMinutes] of desired) {
        const current = existingMap.get(alarmName)
        if (!current || current.periodInMinutes !== periodInMinutes) {
          await chrome.alarms.create(alarmName, { periodInMinutes })
        }
      }
    } catch (error) {
      logger.error('Error reconciling subscription refresh alarms:', error)
    }
  }

  /**
   * One-time browser startup handler (`chrome.runtime.onStartup`).
   * Applies `disableProxyOnStartup` or restores the active proxy without
   * force-reloading user tabs.
   */
  async function handleBrowserStartup(): Promise<void> {
    logger.info('Browser started - applying startup proxy settings and badge')
    const settings = await safeGetSettings()
    if (!settings) return

    if (settings.disableProxyOnStartup) {
      await clearProxySettings({ autoReload: false })

      const hasActiveScript =
        settings.activeScriptId !== null || settings.proxyConfigs.some((script) => script.isActive)
      if (hasActiveScript) {
        const updatedConfigs = settings.proxyConfigs.map((script) => ({
          ...script,
          isActive: false,
        }))

        await SettingsWriter.updateSettings({
          ...settings,
          proxyConfigs: updatedConfigs,
          activeScriptId: null,
        })
      }

      await updateBadge(DEFAULT_BADGE_TEXT, DEFAULT_BADGE_COLOR)
    } else {
      const activeScript = findActiveScript(settings)
      if (activeScript) {
        await setProxySettings(activeScript, { autoReload: false })
      } else {
        await clearProxySettings({ autoReload: false })
      }
      await requestBadgeSync()
    }

    await updateQuickAction()
    await reconcilePacRefreshAlarms()
    await reconcileSubscriptionRefreshAlarms()
  }

  /**
   * Extension install/update handler (`chrome.runtime.onInstalled`).
   * Never runs `disableProxyOnStartup` or force-reloads tabs.
   */
  async function handleInstalled(details: chrome.runtime.InstalledDetails): Promise<void> {
    logger.info('Extension installed/updated - syncing state')

    if (details.reason === 'install') {
      await chrome.storage.local.set({ 'pacify.showOnboarding': true })
      logger.info('First installation detected - onboarding flag set')
    }

    await updateQuickAction()
    await requestBadgeSync()
    await reconcilePacRefreshAlarms()
    await reconcileSubscriptionRefreshAlarms()
  }

  /**
   * Routine MV3 service worker wake initialization.
   * Deliberately side-effect free with respect to active proxy settings and
   * user tabs: only syncs badge/quick-action state and ensures missing alarms.
   */
  async function onWake(): Promise<void> {
    try {
      logger.info('Background service worker waking - syncing badge, quick action, and alarms')

      await updateQuickAction()
      await requestBadgeSync()
      await reconcilePacRefreshAlarms()
      await reconcileSubscriptionRefreshAlarms()

      initRetryCount = 0
      isInitialized = true
      logger.info('Background service worker ready')

      await processMessageQueue()
    } catch (error) {
      logger.error('Initialization error:', error)

      if (initRetryCount < INIT_MAX_RETRIES) {
        initRetryCount++
        const delay = INIT_BASE_DELAY * 2 ** (initRetryCount - 1)
        const delayInMinutes = Math.max(delay / 60000, 0.1)
        logger.info(
          `Retrying initialization in ${delay}ms (attempt ${initRetryCount}/${INIT_MAX_RETRIES})`
        )
        chrome.alarms.create('init-retry', { delayInMinutes })
      } else {
        logger.error(
          `Failed to initialize after ${INIT_MAX_RETRIES} attempts. Background service may not work correctly.`
        )
        await diagnosticsService.logError(
          'INITIALIZATION_FAILED',
          `Failed to initialize background service after ${INIT_MAX_RETRIES} attempts`,
          {
            details: error instanceof Error ? error.stack : String(error),
          }
        )
      }
    }
  }

  const messageHandlers: Partial<
    Record<BackgroundMessageType, (message?: BackgroundMessage) => Promise<void>>
  > = {
    QUICK_SWITCH: async () => {
      StorageService.invalidateCache()
      quickSwitchWarningActive = false
      await updateQuickAction()
      await requestBadgeSync()
    },
    SET_PROXY: async (message?: BackgroundMessage) => {
      if (!message) return
      const { proxy } = message as SetProxyMessage
      await setProxySettings(proxy)
    },
    CLEAR_PROXY: async () => {
      quickSwitchWarningActive = false
      await clearProxySettings()
    },
    SCRIPT_UPDATE: async () => {
      StorageService.invalidateCache()
      await reconcilePacRefreshAlarms()
      await reconcileSubscriptionRefreshAlarms()
      await requestBadgeSync()
    },
    REFRESH_SUBSCRIPTION: async (message?: BackgroundMessage) => {
      if (!message) return
      const { proxyId, subscriptionId } = message as RefreshSubscriptionMessage
      await refreshSubscription(proxyId, subscriptionId)
    },
  }

  async function processMessageQueue(): Promise<void> {
    if (messageQueue.length === 0) return
    logger.info(`Processing ${messageQueue.length} queued message(s) after initialization`)

    while (messageQueue.length > 0) {
      const queuedMessage = messageQueue.shift()
      if (queuedMessage) {
        const { message, sender, sendResponse } = queuedMessage
        try {
          await handleRuntimeMessageInternal(message, sender, sendResponse)
        } catch (error) {
          logger.error('Error processing queued message:', error)
          try {
            sendResponse({
              success: false,
              error: error instanceof Error ? error.message : 'Unknown error',
            })
          } catch (sendError) {
            logger.error('Failed to send error response:', sendError)
          }
        }
      }
    }
  }

  function handleRuntimeMessage(
    message: BackgroundMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void
  ): boolean {
    if (!isInitialized) {
      logger.info(
        `Message ${message.type} received during initialization - queuing for later processing`
      )
      messageQueue.push({ message, sender, sendResponse })
      return true
    }

    void handleRuntimeMessageInternal(message, sender, sendResponse)
    return true
  }

  async function handleRuntimeMessageInternal(
    message: BackgroundMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void
  ): Promise<void> {
    // Defense-in-depth: only accept messages from our own extension
    if (sender.id !== chrome.runtime.id) {
      sendResponse({ success: false, error: 'Unauthorized sender' })
      return
    }

    if (message.type === 'FETCH_SUBSCRIPTION') {
      try {
        const { url, format } = message as FetchSubscriptionMessage
        const parsed = await SubscriptionParser.fetchAndParse(url, format as SubscriptionFormat)
        sendResponse({ success: true, data: parsed })
      } catch (error) {
        logger.error('Error fetching subscription:', error)
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch subscription',
        })
      }
      return
    }

    if (message.type === 'FETCH_PAC') {
      try {
        const { url } = message as FetchPacMessage
        const data = await fetchPacScript(url)
        sendResponse({ success: true, data })
      } catch (error) {
        logger.error('Error fetching PAC script:', error)
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch PAC script',
        })
      }
      return
    }

    const handler = messageHandlers[message.type]
    if (handler) {
      try {
        await handler(message)
        sendResponse({ success: true })
      } catch (error) {
        logger.error(`Error handling message type ${message.type}:`, error)
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        })
      }
    } else {
      logger.warn(`Unhandled message type: ${message.type}`)
      sendResponse({ success: false, error: 'Unhandled message type' })
    }
  }

  async function getNextQuickScript(): Promise<{
    scripts: ProxyConfig[]
    nextScript: ProxyConfig | null
  }> {
    const scripts = (await StorageService.getSettings()).proxyConfigs
    const quickScripts = scripts.filter((script) => script.quickSwitch)
    const activeScriptIndex = quickScripts.findIndex((script) => script.isActive)

    return {
      scripts,
      nextScript:
        activeScriptIndex === -1
          ? quickScripts[0] || null
          : quickScripts[activeScriptIndex + 1] || null,
    }
  }

  async function handleProxyUpdate(nextScript: ProxyConfig | null): Promise<void> {
    if (nextScript) {
      await messageHandlers.SET_PROXY?.({
        type: 'SET_PROXY',
        proxy: nextScript,
      })
    } else {
      await messageHandlers.CLEAR_PROXY?.()
    }
  }

  async function handleActionClick(): Promise<void> {
    try {
      const settings = await StorageService.getSettings()

      if (!settings.quickSwitchEnabled) {
        return
      }

      const { scripts, nextScript } = await getNextQuickScript()
      const quickScripts = scripts.filter((script) => script.quickSwitch)

      if (quickScripts.length === 0) {
        logger.warn('Quick Switch enabled but no scripts in rotation')

        // Clear any active proxy without letting clearProxySettings overwrite
        // the warning badge, then display '!' and open Options so the user can
        // add proxies to Quick Switch rotation.
        quickSwitchWarningActive = true
        await clearProxySettings({ skipBadgeUpdate: true })
        await updateBadge('!', '#FFA500')
        ChromeService.openOptionsPage()

        return
      }

      quickSwitchWarningActive = false

      const currentSettings = await StorageService.getSettings()
      currentSettings.activeScriptId = nextScript?.id ?? null
      currentSettings.proxyConfigs = currentSettings.proxyConfigs.map((s) => ({
        ...s,
        isActive: s.id === currentSettings.activeScriptId,
      }))
      await SettingsWriter.saveSettings(currentSettings)

      await handleProxyUpdate(nextScript)
    } catch (error) {
      logger.error('Action click error:', error)
      await updateBadge('ERR', '#FF0000').catch(() => {
        /* ignore badge update errors */
      })
    }
  }

  function attachAuthListenersIfAvailable(): void {
    const webRequest = chrome.webRequest
    if (!webRequest?.onAuthRequired) return

    if (!webRequest.onAuthRequired.hasListener?.(handleAuthRequired)) {
      webRequest.onAuthRequired.addListener(handleAuthRequired, { urls: ['<all_urls>'] }, [
        'asyncBlocking',
      ])
      logger.info('Auth credential listener registered')
    }
    if (webRequest.onCompleted && !webRequest.onCompleted.hasListener?.(clearAuthAttempt)) {
      webRequest.onCompleted.addListener(clearAuthAttempt, { urls: ['<all_urls>'] })
    }
    if (webRequest.onErrorOccurred && !webRequest.onErrorOccurred.hasListener?.(clearAuthAttempt)) {
      webRequest.onErrorOccurred.addListener(clearAuthAttempt, { urls: ['<all_urls>'] })
    }
  }

  function detachAuthListeners(): void {
    const webRequest = chrome.webRequest
    if (webRequest?.onAuthRequired?.hasListener?.(handleAuthRequired)) {
      webRequest.onAuthRequired.removeListener(handleAuthRequired)
    }
    if (webRequest?.onCompleted?.hasListener?.(clearAuthAttempt)) {
      webRequest.onCompleted.removeListener(clearAuthAttempt)
    }
    if (webRequest?.onErrorOccurred?.hasListener?.(clearAuthAttempt)) {
      webRequest.onErrorOccurred.removeListener(clearAuthAttempt)
    }
    authAttempts.clear()
  }

  async function getActiveProxyCredentials(
    challengerHost?: string
  ): Promise<{ username: string; password: string } | null> {
    const settings = await safeGetSettings()
    return selectActiveProxyCredentials(settings, challengerHost)
  }

  function handleAuthRequired(
    details: chrome.webRequest.OnAuthRequiredDetails,
    callback?: (response: chrome.webRequest.BlockingResponse) => void
  ): chrome.webRequest.BlockingResponse | undefined {
    if (!callback) return undefined

    // Only handle proxy challenges; site auth is left to the browser.
    if (!details.isProxy) {
      callback({})
      return undefined
    }

    const now = Date.now()
    pruneStaleAuthAttempts(now)

    const previous = authAttempts.get(details.requestId)
    const attempts = (previous?.count ?? 0) + 1
    authAttempts.set(details.requestId, { count: attempts, timestamp: now })
    if (attempts > 1) {
      // Stored credentials were rejected once — stop retrying to avoid a loop.
      authAttempts.delete(details.requestId)
      callback({})
      return undefined
    }

    void (async () => {
      try {
        const credentials = await getActiveProxyCredentials(details.challenger?.host)
        callback(credentials ? { authCredentials: credentials } : {})
      } catch (error) {
        logger.error('Error supplying proxy credentials:', error)
        callback({})
      }
    })()
    return undefined
  }

  async function handleAlarm(alarm: chrome.alarms.Alarm): Promise<void> {
    if (alarm.name === 'init-retry') {
      await onWake()
      return
    }

    if (alarm.name.startsWith('sub-refresh-')) {
      await handleSubscriptionAlarm(alarm)
      return
    }

    if (!alarm.name.startsWith('pac-refresh-')) return

    const configId = alarm.name.replace('pac-refresh-', '')

    try {
      const settings = await safeGetSettings()
      if (!settings) return

      const config = settings.proxyConfigs.find((c) => c.id === configId)
      if (!config?.pacScript?.url) {
        logger.warn(`Config ${configId} not found or has no URL, clearing alarm`)
        await chrome.alarms.clear(alarm.name)
        return
      }

      const now = Date.now()
      const lastFetched = config.pacScript.lastFetched || 0
      const intervalMs = (config.pacScript.updateInterval || 0) * 60 * 1000
      const timeSinceLastFetch = now - lastFetched

      if (timeSinceLastFetch < intervalMs * 0.9) {
        return
      }

      const data = await fetchPacScript(config.pacScript.url)

      const updatedConfig: ProxyConfig = {
        ...config,
        pacScript: {
          ...config.pacScript,
          data,
          lastFetched: now,
        },
      }

      await SettingsWriter.updatePACScript(updatedConfig)

      if (config.isActive) {
        await setProxySettings(updatedConfig)
      }

      await diagnosticsService.logInfo(
        'PAC_SCRIPT_REFRESHED',
        `PAC script "${config.name}" refreshed successfully`,
        {
          proxyName: config.name,
          proxyId: config.id,
          url: config.pacScript.url,
        }
      )
    } catch (error) {
      logger.error(`Error refreshing PAC script for config ${configId}:`, error)

      const settings = await safeGetSettings()
      const configForLog = settings?.proxyConfigs.find((c) => c.id === configId)
      await diagnosticsService.logError(
        'PAC_SCRIPT_REFRESH_FAILED',
        error instanceof Error ? error.message : 'Failed to refresh PAC script',
        {
          proxyName: configForLog?.name,
          proxyId: configId,
          url: configForLog?.pacScript?.url,
          details: error instanceof Error ? error.stack : String(error),
        }
      )
    }
  }

  async function handleSubscriptionAlarm(alarm: chrome.alarms.Alarm): Promise<void> {
    const payload = alarm.name.replace('sub-refresh-', '')
    const separatorIndex = payload.indexOf('__')
    if (separatorIndex < 0) return

    const proxyId = payload.slice(0, separatorIndex)
    const subscriptionId = payload.slice(separatorIndex + 2)

    await refreshSubscription(proxyId, subscriptionId)
  }

  async function refreshSubscription(proxyId: string, subscriptionId: string): Promise<void> {
    try {
      const settings = await safeGetSettings()
      if (!settings) return

      const config = settings.proxyConfigs.find((c) => c.id === proxyId)
      if (!config?.autoProxy?.subscriptions) {
        logger.warn(`Config ${proxyId} not found or has no subscriptions`)
        return
      }

      const sub = config.autoProxy.subscriptions.find((s) => s.id === subscriptionId)
      if (!sub) {
        logger.warn(`Subscription ${subscriptionId} not found in config ${proxyId}`)
        return
      }

      if (sub.lastUpdated && sub.updateInterval > 0) {
        const intervalMs = sub.updateInterval * 60 * 1000
        if (Date.now() - sub.lastUpdated < intervalMs * 0.9) {
          return
        }
      }

      logger.info(`Refreshing subscription "${sub.name}" from ${sub.url}`)

      const parsed = await SubscriptionParser.fetchAndParse(sub.url, sub.format)

      const updatedSub: AutoProxySubscription = {
        ...sub,
        cachedRules: parsed.domains,
        ruleCount: parsed.domains.length,
        lastUpdated: Date.now(),
        lastError: undefined,
      }

      const updatedSubscriptions = config.autoProxy.subscriptions.map((s) =>
        s.id === subscriptionId ? updatedSub : s
      )

      const updatedConfig: ProxyConfig = {
        ...config,
        autoProxy: {
          ...config.autoProxy,
          subscriptions: updatedSubscriptions,
        },
      }

      await SettingsWriter.updatePACScript(updatedConfig)

      if (config.isActive && updatedConfig.autoProxy) {
        await setProxySettings(updatedConfig)
      }

      await diagnosticsService.logInfo(
        'SUBSCRIPTION_REFRESHED',
        `Subscription "${sub.name}" refreshed: ${parsed.domains.length} rules`,
        {
          proxyName: config.name,
          proxyId,
          details: `subscriptionId: ${subscriptionId}`,
          url: sub.url,
        }
      )
    } catch (error) {
      logger.error(`Error refreshing subscription ${subscriptionId}:`, error)

      try {
        const settings = await safeGetSettings()
        if (!settings) return

        const config = settings.proxyConfigs.find((c) => c.id === proxyId)
        if (!config?.autoProxy?.subscriptions) return

        const updatedSubscriptions = config.autoProxy.subscriptions.map((s) =>
          s.id === subscriptionId
            ? { ...s, lastError: error instanceof Error ? error.message : 'Failed to refresh' }
            : s
        )

        const updatedConfig: ProxyConfig = {
          ...config,
          autoProxy: {
            ...config.autoProxy,
            subscriptions: updatedSubscriptions,
          },
        }

        await SettingsWriter.updatePACScript(updatedConfig)
      } catch {
        // Ignore errors when updating error state
      }

      await diagnosticsService.logError(
        'SUBSCRIPTION_REFRESH_FAILED',
        error instanceof Error ? error.message : 'Failed to refresh subscription',
        { proxyId, details: `subscriptionId: ${subscriptionId}` }
      )
    }
  }

  function handleStorageChanged(
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string
  ): void {
    const keys = Object.keys(changes)
    const syncSettingsChanged =
      areaName === 'sync' &&
      keys.some((k) => k === 'settings' || k === 'settings_meta' || /^settings_\d+$/.test(k))
    const localBackingChanged =
      areaName === 'local' &&
      keys.some(
        (k) =>
          k === 'pacify_credentials' ||
          k.startsWith('script_') ||
          k.startsWith('sub_rules_') ||
          k.startsWith('auto_rules_')
      )

    if (syncSettingsChanged || localBackingChanged) {
      StorageService.invalidateCache()
    }

    if (syncSettingsChanged) {
      void updateQuickAction()
      void requestBadgeSync()
    }
  }

  /**
   * Synchronously registers all MV3 service worker listeners at top-level.
   * Must be called before any await so Chrome delivers wake-triggering events.
   */
  function registerListeners(): void {
    if (listenersRegistered) return

    chrome.runtime.onMessage.addListener((message, sender, sendResponse) =>
      handleRuntimeMessage(
        message as BackgroundMessage,
        sender as unknown as chrome.runtime.MessageSender,
        sendResponse
      )
    )

    chrome.action.onClicked.addListener(handleActionClick)

    chrome.runtime.onStartup.addListener(() => {
      void handleBrowserStartup()
    })

    chrome.runtime.onInstalled.addListener((details) => {
      void handleInstalled(details)
    })

    chrome.alarms.onAlarm.addListener(handleAlarm)

    chrome.proxy?.settings?.onChange?.addListener(() => {
      void requestBadgeSync()
    })

    chrome.storage?.onChanged?.addListener(handleStorageChanged)

    // Register proxy auth listeners synchronously if optional permissions are
    // already granted (Chrome exposes chrome.webRequest.onAuthRequired when granted).
    attachAuthListenersIfAvailable()

    chrome.permissions?.onAdded?.addListener(() => {
      attachAuthListenersIfAvailable()
    })

    chrome.permissions?.onRemoved?.addListener((permissions) => {
      const removed = permissions.permissions ?? []
      if (removed.includes('webRequest') || removed.includes('webRequestAuthProvider')) {
        detachAuthListeners()
      }
    })

    listenersRegistered = true
    logger.info('Event listeners registered')
  }

  return {
    registerListeners,
    onWake,
    handleBrowserStartup,
    handleInstalled,
    handleActionClick,
    handleAlarm,
    handleAuthRequired,
    clearAuthAttempt,
    reconcilePacRefreshAlarms,
    reconcileSubscriptionRefreshAlarms,
    updateBadge,
    requestBadgeSync,
    getAuthAttemptsSize: () => authAttempts.size,
  }
}
