<script lang="ts">
import { I18nService } from '@/services/i18n/i18nService'
import { SettingsWriter } from '@/services/SettingsWriter'
import { toastStore } from '@/stores/toastStore'
import { Download, HardDrive, RefreshCw, Upload } from '@/utils/icons'
import Button from './Button.svelte'
import ConfirmDialog from './ConfirmDialog.svelte'
import ExportModal from './ExportModal.svelte'
import ImportModal from './ImportModal.svelte'
import Text from './Text.svelte'

interface Props {
  onRestore: () => Promise<void>
}

let { onRestore }: Props = $props()

let fileInputElement: HTMLInputElement | undefined = $state()
let showImport = $state(false)
let showExport = $state(false)
// Unlike Import (which previews before writing), Restore is a blind overwrite,
// so gate it behind an explicit destructive confirm.
let showRestoreConfirm = $state(false)
let pendingRestoreFile = $state<File | null>(null)

// Handle the backup action
async function handleBackup() {
  try {
    await SettingsWriter.backupSettings()
    toastStore.show(I18nService.getMessage('backupSuccess'), 'success')
  } catch (error) {
    toastStore.show(I18nService.getMessage('backupFailed'), 'error')
    console.error('Backup error:', error)
  }
}

// Trigger the hidden file input
function triggerFileInput() {
  fileInputElement?.click()
}

// A file was chosen — hold it and ask for confirmation before overwriting.
function handleFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input?.files?.[0]
  if (file) {
    pendingRestoreFile = file
    showRestoreConfirm = true
  }
  if (input) input.value = ''
}

function cancelRestore() {
  pendingRestoreFile = null
  showRestoreConfirm = false
}

// Perform the restore after the user confirms the overwrite.
async function confirmRestore() {
  const file = pendingRestoreFile
  showRestoreConfirm = false
  pendingRestoreFile = null
  if (!file) return
  try {
    await SettingsWriter.restoreSettings(file)
    toastStore.show(I18nService.getMessage('restoreSuccess'), 'success')
    await onRestore()
  } catch (error) {
    const errorMessage = (error as Error).message || I18nService.getMessage('restoreFailed')
    toastStore.show(errorMessage, 'error')
    console.error('Restore error:', error)
  }
}
</script>

<div
  class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 shadow-xs overflow-hidden"
>
  <!-- Group 1 label: Local Backup -->
  <div class="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2">
    <HardDrive size={13} class="text-slate-400 dark:text-slate-500 shrink-0" />
    <Text
      size="xs"
      weight="semibold"
      classes="text-slate-500 dark:text-slate-400 uppercase tracking-wider"
    >
      {I18nService.getMessage('localBackup')}
    </Text>
  </div>

  <!-- Backup row -->
  <div class="flex items-center gap-4 px-4 py-3.5">
    <div class="flex items-center gap-3 flex-1 min-w-0">
      <div
        class="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0"
      >
        <Download size={15} />
      </div>
      <div class="min-w-0">
        <p class="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
          {I18nService.getMessage('backupSettings')}
        </p>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          {I18nService.getMessage('backupDescription')}
        </p>
      </div>
    </div>
    <Button
      color="secondary"
      size="sm"
      onclick={handleBackup}
      aria-label="Save backup of all proxy configurations and settings"
      data-testid="backup-btn"
    >
      {I18nService.getMessage('save')}
    </Button>
  </div>

  <!-- Restore row -->
  <div class="flex items-center gap-4 px-4 py-3.5">
    <div class="flex items-center gap-3 flex-1 min-w-0">
      <div
        class="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0"
      >
        <RefreshCw size={15} />
      </div>
      <div class="min-w-0">
        <p class="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
          {I18nService.getMessage('restoreSettings')}
        </p>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          {I18nService.getMessage('restoreDescription')}
        </p>
      </div>
    </div>
    <Button
      color="secondary"
      size="sm"
      onclick={triggerFileInput}
      aria-label="Load backup file to restore configurations"
      data-testid="restore-btn"
    >
      {I18nService.getMessage('loadAction')}
    </Button>
    <input
      bind:this={fileInputElement}
      type="file"
      accept=".json"
      onchange={handleFileSelected}
      class="hidden"
      aria-label="Upload backup file to restore configurations"
      data-testid="restore-file-input"
    >
  </div>

  <!-- Group 2 label: Import & Export -->
  <div class="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2">
    <RefreshCw size={13} class="text-slate-400 dark:text-slate-500 shrink-0" />
    <Text
      size="xs"
      weight="semibold"
      classes="text-slate-500 dark:text-slate-400 uppercase tracking-wider"
    >
      {I18nService.getMessage('importAndExport')}
    </Text>
  </div>

  <!-- Import row -->
  <div class="flex items-center gap-4 px-4 py-3.5">
    <div class="flex items-center gap-3 flex-1 min-w-0">
      <div
        class="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0"
      >
        <Upload size={15} />
      </div>
      <div class="min-w-0">
        <p class="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
          {I18nService.getMessage('importSettings')}
        </p>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          {I18nService.getMessage('importDescription')}
        </p>
      </div>
    </div>
    <Button
      color="secondary"
      size="sm"
      onclick={() => (showImport = true)}
      aria-label="Import proxy configurations from another extension"
      data-testid="import-btn"
    >
      {I18nService.getMessage('importAction')}
    </Button>
  </div>

  <!-- Export row -->
  <div class="flex items-center gap-4 px-4 py-3.5">
    <div class="flex items-center gap-3 flex-1 min-w-0">
      <div
        class="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0"
      >
        <Download size={15} />
      </div>
      <div class="min-w-0">
        <p class="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
          {I18nService.getMessage('exportSettings')}
        </p>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          {I18nService.getMessage('exportDescription')}
        </p>
      </div>
    </div>
    <Button
      color="secondary"
      size="sm"
      onclick={() => (showExport = true)}
      aria-label="Export proxy configurations to other formats"
      data-testid="export-btn"
    >
      {I18nService.getMessage('export')}
    </Button>
  </div>
</div>

{#if showImport}
  <ImportModal
    onClose={() => (showImport = false)}
    onImported={async () => {
      await onRestore()
    }}
  />
{/if}

{#if showExport}
  <ExportModal onClose={() => (showExport = false)} />
{/if}

<ConfirmDialog
  bind:open={showRestoreConfirm}
  variant="danger"
  title={I18nService.getMessage('restoreOverwriteTitle')}
  message={I18nService.getMessage('restoreOverwriteMessage')}
  confirmLabel={I18nService.getMessage('restoreSettings')}
  onConfirm={confirmRestore}
  onCancel={cancelRestore}
/>
