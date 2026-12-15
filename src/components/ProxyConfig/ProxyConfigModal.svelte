<script lang="ts">
import { tick } from 'svelte'
import { cubicOut } from 'svelte/easing'
import { slide } from 'svelte/transition'
import type { ProxyConfig, ProxyMode, ProxyServer, ProxySettings } from '@/interfaces'
import { I18nService } from '@/services/i18n/i18nService'
import { logger } from '@/services/LoggerService'
import { SettingsWriter } from '@/services/SettingsWriter'
import { toastStore } from '@/stores/toastStore'
import { toChromeProxyServer } from '@/utils/chrome'
import { getRandomProxyColor } from '@/utils/colors'
import { fetchPacViaBackground } from '@/utils/fetchPac'
import { AlertCircle, Globe, Power, Radar, Settings, Zap } from '@/utils/icons'
import Button from '../Button.svelte'
import Modal from '../Modal.svelte'
import Text from '../Text.svelte'
import BasicSettings from './BasicSettings.svelte'
import ConnectionTypeSelect from './ConnectionTypeSelect.svelte'
import ManualProxyConfiguration from './ManualProxyConfiguration.svelte'
import PACScriptSettings from './PACScriptSettings.svelte'

interface Props {
  proxyConfig?: ProxyConfig
  onSave: (config: Omit<ProxyConfig, 'id'>, activate: boolean) => Promise<void>
  onCancel: () => void
  // Picking "Route by site" in the connection-type dropdown hands off to the
  // rule-based routing editor (item 10). Only offered when creating.
  onSwitchToRouting?: () => void
}

let { proxyConfig = undefined, onSave, onCancel, onSwitchToRouting }: Props = $props()

// Which footer verb was pressed: "Save" (false) or "Save & Turn On" (true).
let activateOnSave = $state(false)

const DEFAULT_PROXY_CONFIG: ProxyServer = {
  scheme: 'http',
  host: '',
  port: '',
  username: '',
  password: '',
}

// Basic Settings
let name = $state<string>('')
// Use existing color for editing, random color for new proxies
let color = $state<string>('')
let badgeLabel = $state<string>('')
let isActive = $state<boolean>(false)
let quickSwitch = $state<boolean>(false)

// Proxy Mode
let proxyMode = $state<ProxyMode>('fixed_servers')

// PAC Script Settings
let editorContent = $state<string>('')
let pacUrl = $state<string>('')
let pacMandatory = $state<boolean>(false)
let updateInterval = $state<number>(0)
let lastFetched = $state<number | undefined>(undefined)

$effect(() => {
  // Initialize state from proxyConfig
  name = proxyConfig?.name || ''
  color = proxyConfig?.color || getRandomProxyColor()
  badgeLabel = proxyConfig?.badgeLabel || ''
  isActive = proxyConfig?.isActive || false
  quickSwitch = proxyConfig?.quickSwitch || false
  proxyMode = proxyConfig?.mode || 'fixed_servers'
  editorContent = proxyConfig?.pacScript?.data || ''
  pacUrl = proxyConfig?.pacScript?.url || ''
  pacMandatory = proxyConfig?.pacScript?.mandatory || false
  updateInterval = proxyConfig?.pacScript?.updateInterval || 0
  lastFetched = proxyConfig?.pacScript?.lastFetched

  // Initialize manual proxy settings
  // Merge existing configs with defaults to ensure all fields (including username/password) are present
  proxySettings = {
    singleProxy: { ...DEFAULT_PROXY_CONFIG, ...proxyConfig?.rules?.singleProxy },
    proxyForHttp: { ...DEFAULT_PROXY_CONFIG, ...proxyConfig?.rules?.proxyForHttp },
    proxyForHttps: { ...DEFAULT_PROXY_CONFIG, ...proxyConfig?.rules?.proxyForHttps },
    proxyForFtp: { ...DEFAULT_PROXY_CONFIG, ...proxyConfig?.rules?.proxyForFtp },
    fallbackProxy: { ...DEFAULT_PROXY_CONFIG, ...proxyConfig?.rules?.fallbackProxy },
    bypassList: proxyConfig?.rules?.bypassList || [],
  }
  useSharedProxy = proxyConfig?.rules?.singleProxy !== undefined ? true : !proxyConfig?.rules
  // Initialize bypassListContent directly from proxyConfig to avoid reading from proxySettings
  bypassListContent = (proxyConfig?.rules?.bypassList || []).join('\n')
})

async function handlePacRefresh() {
  if (!pacUrl) return

  try {
    const data = await fetchPacViaBackground(pacUrl)
    editorContent = data
    lastFetched = Date.now()

    // For existing scripts, immediately persist the lastFetched timestamp
    // This ensures the background alarm system uses the correct timestamp
    if (proxyConfig?.id) {
      const updatedConfig: ProxyConfig = {
        ...proxyConfig,
        pacScript: {
          ...proxyConfig.pacScript,
          data,
          lastFetched,
        },
      }
      await SettingsWriter.updatePACScript(updatedConfig)
    }

    // Show success message
    const successMsg =
      I18nService.getMessage('pacScriptRefreshed') || 'PAC script refreshed successfully'
    toastStore.show(successMsg, 'success')
  } catch (error) {
    logger.error('Error refreshing PAC script:', error)
    const errorMsg =
      I18nService.getMessage('pacScriptRefreshFailed') || 'Failed to refresh PAC script'
    toastStore.show(errorMsg, 'error')
  }
}

// Manual Proxy Settings
let proxySettings = $state<ProxySettings>({
  singleProxy: { ...DEFAULT_PROXY_CONFIG },
  proxyForHttp: { ...DEFAULT_PROXY_CONFIG },
  proxyForHttps: { ...DEFAULT_PROXY_CONFIG },
  proxyForFtp: { ...DEFAULT_PROXY_CONFIG },
  fallbackProxy: { ...DEFAULT_PROXY_CONFIG },
  bypassList: [],
})
let useSharedProxy = $state<boolean>(true)
let bypassListContent = $state<string>('')

// Other state variables
let errorMessage = $state<string>('')
let isSubmitting = $state<boolean>(false)

async function handleSubmit(event: Event) {
  event.preventDefault()
  if (isSubmitting) return
  errorMessage = ''

  if (!name.trim()) {
    errorMessage = I18nService.getMessage('nameRequired')
    tick().then(() => {
      document
        .querySelector('[data-error-message]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    return
  }

  try {
    isSubmitting = true

    const config: ProxyConfig = {
      mode: proxyMode as ProxyMode,
      name: name.trim(),
      color,
      badgeLabel: badgeLabel.trim() || undefined,
      isActive,
      quickSwitch,
    }

    if (proxyMode === 'pac_script') {
      // If using PAC URL, fetch the script if it hasn't been fetched yet or URL changed
      if (pacUrl) {
        const urlChanged = proxyConfig?.pacScript?.url !== pacUrl
        const needsInitialFetch = !lastFetched || urlChanged

        if (needsInitialFetch) {
          try {
            const data = await fetchPacViaBackground(pacUrl)
            editorContent = data
            lastFetched = Date.now()
          } catch (error) {
            logger.error('Error fetching PAC script:', error)
            errorMessage =
              I18nService.getMessage('pacScriptFetchError') || 'Failed to fetch PAC script from URL'
            tick().then(() => {
              document
                .querySelector('[data-error-message]')
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            })
            // Error is shown in modal via errorMessage, no need for toast notification
            return // Don't save if fetch fails
          }
        }
      }

      config.pacScript = {
        url: pacUrl,
        data: pacUrl ? editorContent.trim() : editorContent.trim(),
        mandatory: pacMandatory,
        updateInterval: pacUrl ? updateInterval : undefined,
        lastFetched: pacUrl ? lastFetched : undefined,
      }
    } else if (proxyMode === 'fixed_servers') {
      config.rules = {
        bypassList: bypassListContent.split('\n').filter((line) => line.trim()),
      }

      if (useSharedProxy) {
        config.rules.singleProxy = proxySettings.singleProxy
      } else {
        // For individual proxies, add only those with hosts
        if (proxySettings.proxyForHttp?.host?.trim())
          config.rules.proxyForHttp = proxySettings.proxyForHttp
        if (proxySettings.proxyForHttps?.host?.trim())
          config.rules.proxyForHttps = proxySettings.proxyForHttps
        if (proxySettings.proxyForFtp?.host?.trim())
          config.rules.proxyForFtp = proxySettings.proxyForFtp
        if (proxySettings.fallbackProxy?.host?.trim())
          config.rules.fallbackProxy = proxySettings.fallbackProxy
      }

      // A fixed_servers config with no fully-specified server cannot be
      // applied: Chrome rejects the whole payload and silently keeps the
      // previous setting, so the UI would show the proxy as active while
      // traffic went out unproxied. toChromeProxyServer is the same predicate
      // the Chrome boundary uses, so the form and the apply step agree.
      const usable = [
        config.rules.singleProxy,
        config.rules.proxyForHttp,
        config.rules.proxyForHttps,
        config.rules.proxyForFtp,
        config.rules.fallbackProxy,
      ].some((server) => toChromeProxyServer(server) !== null)

      if (!usable) {
        errorMessage = I18nService.getMessage('invalidProxyPort')
        tick().then(() => {
          document
            .querySelector('[data-error-message]')
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        })
        return
      }
    }

    await onSave(config, activateOnSave)
  } catch (error) {
    logger.error('Error saving proxy configuration:', error)
    errorMessage =
      error instanceof Error ? error.message : I18nService.getMessage('invalidConfiguration')
    tick().then(() => {
      document
        .querySelector('[data-error-message]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  } finally {
    isSubmitting = false
  }
}

function handleClose() {
  onCancel()
}
</script>

<Modal
  title={proxyConfig
    ? I18nService.getMessage('editProxy') || 'Edit Proxy'
    : I18nService.getMessage('proxyConfiguration')}
  subtitle={proxyConfig
    ? `Editing: ${proxyConfig.name}`
    : I18nService.getMessage('createProxySubtitle')}
  titleId="editor-title"
  size="xl"
  onClose={handleClose}
  testId="proxy-config-modal"
  titleTestId="modal-title"
  closeTestId="modal-close-btn"
>
  {#snippet icon()}
    <Settings size={18} />
  {/snippet}

  <form id="proxy-config-form" class="space-y-5" onsubmit={handleSubmit}>
    <!-- Basic Settings Section -->
    <div
      class="rounded-xl p-4 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800"
    >
      <BasicSettings bind:name bind:color bind:badgeLabel bind:isActive />
    </div>

    <!-- Connection type — de-jargoned "what kind of proxy" (item 9/10) -->
    <div>
      <span class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
        {I18nService.getMessage('connectionType')}
        <span class="text-red-500">*</span>
      </span>
      <ConnectionTypeSelect
        bind:value={proxyMode}
        onRouteBySite={proxyConfig ? undefined : onSwitchToRouting}
      />
    </div>

    <!-- Mode-specific Configuration -->
    {#key proxyMode}
      <div transition:slide={{ duration: 180, easing: cubicOut }}>
        {#if proxyMode === 'system'}
          <div
            class="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-3"
          >
            <div
              class="w-8 h-8 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0"
            >
              <Globe size={16} />
            </div>
            <Text as="p" size="sm" color="muted">{I18nService.getMessage('systemProxy')}</Text>
          </div>
        {:else if proxyMode === 'direct'}
          <div
            class="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-3"
          >
            <div
              class="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0"
            >
              <Zap size={16} />
            </div>
            <Text as="p" size="sm" color="muted">{I18nService.getMessage('directModeHelp')}</Text>
          </div>
        {:else if proxyMode === 'auto_detect'}
          <div
            class="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-3"
          >
            <div
              class="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0"
            >
              <Radar size={16} />
            </div>
            <Text as="p" size="sm" color="muted">
              {I18nService.getMessage('autoDetectModeHelp')}
            </Text>
          </div>
        {:else if proxyMode === 'pac_script'}
          <PACScriptSettings
            bind:pacUrl
            bind:pacMandatory
            bind:editorContent
            bind:updateInterval
            bind:lastFetched
            onRefresh={handlePacRefresh}
          />
        {:else if proxyMode === 'fixed_servers'}
          <ManualProxyConfiguration bind:useSharedProxy bind:proxySettings bind:bypassListContent />
        {/if}
      </div>
    {/key}

    <!-- Error Message -->
    {#if errorMessage}
      <div
        class="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/70"
        data-error-message
        role="alert"
        transition:slide={{ duration: 180 }}
      >
        <AlertCircle size={16} class="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
        <Text as="p" size="sm" classes="text-red-700 dark:text-red-300 font-medium">
          {errorMessage}
        </Text>
      </div>
    {/if}
  </form>

  {#snippet footer()}
    <Button type="button" onclick={handleClose} color="ghost" data-testid="modal-cancel-btn">
      {I18nService.getMessage('cancel')}
    </Button>

    <!-- "Save" persists without changing the active proxy -->
    <Button
      type="submit"
      form="proxy-config-form"
      onclick={() => (activateOnSave = false)}
      disabled={isSubmitting}
      color="secondary"
      data-testid="modal-save-btn"
    >
      {I18nService.getMessage('save')}
    </Button>

    <!-- "Save & Turn On" persists then activates -->
    <Button
      type="submit"
      form="proxy-config-form"
      onclick={() => (activateOnSave = true)}
      disabled={isSubmitting}
      color="primary"
      data-testid="modal-save-activate-btn"
    >
      {#snippet icon()}
        {#if isSubmitting}
          <svg class="w-4 h-4 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
            <circle
              class="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              stroke-width="4"
              fill="none"
            ></circle>
            <path
              class="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
        {:else}
          <Power size={15} />
        {/if}
      {/snippet}
      {I18nService.getMessage('saveAndTurnOn') || 'Save & Turn On'}
    </Button>
  {/snippet}
</Modal>
