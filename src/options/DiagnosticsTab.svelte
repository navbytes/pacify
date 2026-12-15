<script lang="ts">
import { onMount } from 'svelte'
import Button from '@/components/Button.svelte'
import ConfirmDialog from '@/components/ConfirmDialog.svelte'
import LoadingSpinner from '@/components/common/LoadingSpinner.svelte'
import SectionHeader from '@/components/ProxyConfigs/SectionHeader.svelte'
import Text from '@/components/Text.svelte'
import ToggleSwitch from '@/components/ToggleSwitch.svelte'
import type { DiagnosticLogEntry } from '@/interfaces/error'
import type { ProxyConfig } from '@/interfaces/settings'
import { diagnosticsService } from '@/services/DiagnosticsService'
import { I18nService } from '@/services/i18n/i18nService'
import { StorageService } from '@/services/StorageService'
import { toastStore } from '@/stores/toastStore'
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCheck,
  ChevronDown,
  Download,
  HardDrive,
  Info,
  Server,
  Shield,
  Trash2,
} from '@/utils/icons'

let logs = $state<DiagnosticLogEntry[]>([])
let expandedLogIds = $state<Set<string>>(new Set())
let isLoading = $state(true)
let loggingEnabled = $state(false)
let showClearConfirm = $state(false)

// System status state
let activeProxy = $state<ProxyConfig | null>(null)
let totalProxies = $state(0)
let storageUsage = $state<{ used: number; total: number } | null>(null)
let extensionVersion = $state('')

onMount(async () => {
  const prefs = await StorageService.getPreferences()
  loggingEnabled = prefs.loggingEnabled ?? false
  await Promise.all([loadLogs(), loadSystemStatus()])
  isLoading = false
})

async function handleLoggingToggle(enabled: boolean) {
  loggingEnabled = enabled
  await StorageService.savePreferences({ loggingEnabled: enabled })
  toastStore.show(enabled ? 'Activity logging enabled' : 'Activity logging disabled', 'success')
}

async function loadSystemStatus() {
  try {
    const settings = await StorageService.getSettings()
    totalProxies = settings.proxyConfigs.length
    activeProxy = settings.proxyConfigs.find((p) => p.isActive) || null

    const manifest = chrome.runtime.getManifest()
    extensionVersion = manifest.version

    if (chrome.storage.local.getBytesInUse) {
      const bytesUsed = await chrome.storage.local.getBytesInUse(null)
      storageUsage = {
        used: bytesUsed,
        total: chrome.storage.local.QUOTA_BYTES || 5242880, // 5MB default
      }
    }
  } catch (error) {
    console.error('Failed to load system status:', error)
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getProxyModeLabel(mode: string): string {
  const labels: Record<string, string> = {
    direct: I18nService.getMessage('modeDirect') || 'Direct',
    auto_detect: I18nService.getMessage('modeAutoDetect') || 'Auto-detect',
    pac_script: I18nService.getMessage('modePacScript') || 'PAC Script',
    fixed_servers: I18nService.getMessage('modeManual') || 'Manual',
    system: I18nService.getMessage('modeSystem') || 'System',
  }
  return labels[mode] || mode
}

async function loadLogs() {
  logs = await diagnosticsService.getLogs()
}

function toggleExpanded(logId: string) {
  if (expandedLogIds.has(logId)) {
    expandedLogIds.delete(logId)
  } else {
    expandedLogIds.add(logId)
    diagnosticsService.markAsRead([logId])
  }
  expandedLogIds = new Set(expandedLogIds)
}

async function handleExport() {
  try {
    const json = await diagnosticsService.exportLogs()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pacify-diagnostics-${new Date().toISOString().split('T')[0]}.json`
    a.click()
    URL.revokeObjectURL(url)
    toastStore.show(
      I18nService.getMessage('diagnosticsExported') || 'Diagnostics exported successfully',
      'success'
    )
  } catch (error) {
    console.error('Failed to export diagnostics:', error)
    toastStore.show(
      I18nService.getMessage('diagnosticsExportFailed') || 'Failed to export diagnostics',
      'error'
    )
  }
}

async function handleConfirmClear() {
  try {
    await diagnosticsService.clearLogs()
    logs = []
    expandedLogIds.clear()
    toastStore.show(
      I18nService.getMessage('diagnosticsCleared') || 'Diagnostics cleared successfully',
      'success'
    )
  } catch (error) {
    console.error('Failed to clear diagnostics:', error)
    toastStore.show(
      I18nService.getMessage('diagnosticsClearFailed') || 'Failed to clear diagnostics',
      'error'
    )
  }
}

async function handleMarkAllRead() {
  await diagnosticsService.markAllAsRead()
  await loadLogs()
  toastStore.show(
    I18nService.getMessage('allLogsMarkedRead') || 'All logs marked as read',
    'success'
  )
}

function getSeverityIcon(severity: DiagnosticLogEntry['severity']) {
  switch (severity) {
    case 'error':
      return AlertCircle
    case 'warning':
      return AlertTriangle
    case 'info':
      return Info
  }
}

function getSeverityColor(severity: DiagnosticLogEntry['severity']) {
  switch (severity) {
    case 'error':
      return 'text-red-600 dark:text-red-400'
    case 'warning':
      return 'text-amber-600 dark:text-amber-400'
    case 'info':
      return 'text-blue-600 dark:text-blue-400'
  }
}

function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp)
  const now = Date.now()
  const diff = now - timestamp

  if (diff < 60000) {
    return I18nService.getMessage('justNow') || 'Just now'
  }
  if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000)
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
  }
  if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000)
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  }
  if (diff < 604800000) {
    const days = Math.floor(diff / 86400000)
    return `${days} ${days === 1 ? 'day' : 'days'} ago`
  }

  return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`
}
</script>

<div class="py-7 space-y-6">
  <!-- Unified Section Header -->
  <SectionHeader
    icon={Activity}
    title={I18nService.getMessage('diagnostics') || 'Diagnostics'}
    description={I18nService.getMessage('diagnosticsDesc') ||
      'View error logs and diagnostic information for debugging'}
    iconColor="blue"
  >
    {#snippet rightContent()}
      <div class="flex items-center gap-2.5">
        <label
          for="loggingEnabledToggle"
          class="text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
        >
          Enable logging
        </label>
        <ToggleSwitch
          id="loggingEnabledToggle"
          checked={loggingEnabled}
          onchange={handleLoggingToggle}
          aria-label="Toggle activity logging"
        />
      </div>
    {/snippet}
  </SectionHeader>

  <!-- System Status Panel -->
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    <!-- Active Proxy Status -->
    <div
      class="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-2"
    >
      <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>{I18nService.getMessage('activeProxy') || 'Active Proxy'}</span>
        <Shield size={15} />
      </div>
      <p class="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
        {#if activeProxy}
          {activeProxy.name}
        {:else}
          {I18nService.getMessage('noActiveProxy') || 'None'}
        {/if}
      </p>
      {#if activeProxy}
        <div class="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
          <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
          <span class="truncate">{getProxyModeLabel(activeProxy.mode)}</span>
        </div>
      {:else}
        <div class="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span class="w-2 h-2 rounded-full bg-slate-400 shrink-0"></span>
          <span>{I18nService.getMessage('directConnection') || 'Direct connection'}</span>
        </div>
      {/if}
    </div>

    <!-- Proxy Count -->
    <div
      class="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-2"
    >
      <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>{I18nService.getMessage('configuredProxies') || 'Configured Proxies'}</span>
        <Server size={15} />
      </div>
      <p class="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {totalProxies}
      </p>
    </div>

    <!-- Storage Usage -->
    <div
      class="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-2"
    >
      <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>{I18nService.getMessage('storageUsed') || 'Storage Used'}</span>
        <HardDrive size={15} />
      </div>
      <p class="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {#if storageUsage}
          {formatBytes(storageUsage.used)}
        {:else}
          --
        {/if}
      </p>
      {#if storageUsage}
        <div class="space-y-1">
          <div class="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              class="h-full bg-blue-600 dark:bg-blue-500 rounded-full transition-all"
              style="width: {Math.min((storageUsage.used / storageUsage.total) * 100, 100)}%"
            ></div>
          </div>
          <p class="text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {((storageUsage.used / storageUsage.total) * 100).toFixed(1)}% of
            {formatBytes(storageUsage.total)}
          </p>
        </div>
      {/if}
    </div>

    <!-- Extension Info -->
    <div
      class="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-2"
    >
      <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>{I18nService.getMessage('extensionVersion') || 'Extension Version'}</span>
        <Activity size={15} />
      </div>
      <p class="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
        v{extensionVersion}
      </p>
      <p class="text-xs tabular-nums text-slate-500 dark:text-slate-400">
        {I18nService.getMessage('logsCount') || 'Activity Logs'}: {logs.length}
      </p>
    </div>
  </div>

  <!-- Activity Log Container -->
  <div
    class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden"
  >
    <div
      class="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
    >
      <div>
        <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {I18nService.getMessage('activityLog') || 'Activity Log'}
        </h3>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {loggingEnabled
            ? 'Recording proxy events'
            : 'Logging is off — enable to record proxy events'}
        </p>
      </div>

      {#if logs.length > 0}
        <div class="flex items-center gap-2">
          <Button color="secondary" size="sm" onclick={handleMarkAllRead}>
            {#snippet icon()}
              <CheckCheck size={14} />
            {/snippet}
            {I18nService.getMessage('markAllRead') || 'Mark all read'}
          </Button>

          <Button color="secondary" size="sm" onclick={handleExport}>
            {#snippet icon()}
              <Download size={14} />
            {/snippet}
            {I18nService.getMessage('export') || 'Export'}
          </Button>

          <Button color="error" minimal size="sm" onclick={() => (showClearConfirm = true)}>
            {#snippet icon()}
              <Trash2 size={14} />
            {/snippet}
            {I18nService.getMessage('clearAll') || 'Clear all'}
          </Button>
        </div>
      {/if}
    </div>

    {#if isLoading}
      <div class="flex items-center justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    {:else if logs.length === 0}
      <div class="flex flex-col items-center justify-center py-12 px-4 text-center">
        <div
          class="w-11 h-11 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center mb-3"
        >
          <CheckCheck size={20} class="text-emerald-600 dark:text-emerald-400" />
        </div>
        <h4 class="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {I18nService.getMessage('noErrors') || 'No errors detected'}
        </h4>
        <Text as="p" size="xs" color="muted" classes="mt-1">
          {I18nService.getMessage('noErrorsDesc') || 'Your proxies are working fine!'}
        </Text>
      </div>
    {:else}
      <div class="divide-y divide-slate-200 dark:divide-slate-800">
        {#each logs as log (log.id)}
          {@const SeverityIcon = getSeverityIcon(log.severity)}
          {@const isExpanded = expandedLogIds.has(log.id)}
          <div class={!log.read ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}>
            <button
              type="button"
              onclick={() => toggleExpanded(log.id)}
              class="w-full px-4 py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left cursor-pointer"
            >
              <SeverityIcon class="w-4 h-4 {getSeverityColor(log.severity)} shrink-0 mt-0.5" />

              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span
                    class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold uppercase tracking-wide
                    {log.severity === 'error'
                      ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                      : log.severity === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                        : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'}"
                  >
                    {log.severity}
                  </span>
                  <span class="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {formatTimestamp(log.timestamp)}
                  </span>
                  {#if log.proxyName}
                    <span class="text-xs text-slate-400 dark:text-slate-500">·</span>
                    <span class="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {log.proxyName}
                    </span>
                  {/if}
                </div>

                <p class="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                  {log.type}
                </p>
                <p class="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{log.message}</p>
              </div>

              <ChevronDown
                class="w-4 h-4 text-slate-400 shrink-0 transition-transform mt-0.5 {isExpanded
                  ? 'rotate-180'
                  : ''}"
              />
            </button>

            {#if isExpanded}
              <div
                class="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/30"
              >
                <div class="flex gap-3">
                  <div class="w-4 shrink-0"></div>
                  <div class="flex-1 space-y-3 min-w-0">
                    {#if log.details}
                      <div>
                        <Text as="p" size="xs" weight="medium" color="secondary">
                          {I18nService.getMessage('details') || 'Details'}
                        </Text>
                        <Text
                          as="pre"
                          size="xs"
                          classes="text-slate-700 dark:text-slate-300 font-mono whitespace-pre-wrap bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg mt-1"
                        >
                          {log.details}
                        </Text>
                      </div>
                    {/if}

                    {#if log.url}
                      <div>
                        <Text as="p" size="xs" weight="medium" color="secondary">
                          {I18nService.getMessage('url') || 'URL'}
                        </Text>
                        <Text
                          as="p"
                          size="xs"
                          classes="text-slate-700 dark:text-slate-300 font-mono break-all mt-1"
                        >
                          {log.url}
                        </Text>
                      </div>
                    {/if}

                    {#if log.stack}
                      <div>
                        <Text as="p" size="xs" weight="medium" color="secondary">
                          {I18nService.getMessage('stackTrace') || 'Stack Trace'}
                        </Text>
                        <Text
                          as="pre"
                          size="xs"
                          classes="text-slate-700 dark:text-slate-300 font-mono whitespace-pre-wrap bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg max-h-64 overflow-auto mt-1"
                        >
                          {log.stack}
                        </Text>
                      </div>
                    {/if}

                    <div class="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {I18nService.getMessage('logId') || 'ID'}: {log.id}
                    </div>
                  </div>
                </div>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

<ConfirmDialog
  bind:open={showClearConfirm}
  title={I18nService.getMessage('clearAll') || 'Clear all'}
  message={I18nService.getMessage('confirmClearLogs') || 'Clear all diagnostic logs?'}
  confirmLabel={I18nService.getMessage('clearAll') || 'Clear all'}
  cancelLabel={I18nService.getMessage('cancel') || 'Cancel'}
  variant="danger"
  onConfirm={handleConfirmClear}
  onCancel={() => {}}
/>
