<script lang="ts">
import type { ProxyConfig } from '@/interfaces'
import { I18nService } from '@/services/i18n/i18nService'
import type { ImportResult, ImportSourceType, ImportStrategy } from '@/services/import'
import { detectCurrentProxy, ImportService } from '@/services/import'
import { SettingsWriter } from '@/services/SettingsWriter'
import { settingsStore } from '@/stores/settingsStore'
import { toastStore } from '@/stores/toastStore'
import { flexPatterns, inputVariants } from '@/utils/classPatterns'
import { cn } from '@/utils/cn'
import { AlertTriangle, Check, Copy, Download, FileText, Power, Radar, Upload } from '@/utils/icons'
import Button from './Button.svelte'
import Modal from './Modal.svelte'
import Text from './Text.svelte'

interface Props {
  onImported: () => Promise<void>
  onClose: () => void
}

let { onImported, onClose }: Props = $props()

type Step = 'input' | 'preview' | 'done'

let step = $state<Step>('input')
let rawText = $state('')
let errorMessage = $state('')
let isBusy = $state(false)
let result = $state<ImportResult | null>(null)
let strategy = $state<ImportStrategy>('merge')
let backupDone = $state(false)
let fileInput: HTMLInputElement | undefined = $state()
let committed = $state<ProxyConfig[]>([])
// First imported config worth activating (a Direct config needs no activation).
let activatable = $derived(committed.find((c) => c.mode !== 'direct'))

const SOURCE_LABEL_KEYS: Record<ImportSourceType, string> = {
  switchyomega: 'importSourceSwitchyOmega',
  foxyproxy: 'importSourceFoxyProxy',
  pac: 'importSourcePac',
  pacify: 'importSourcePacify',
  unknown: 'importSourceUnknown',
}

function sourceLabel(source: ImportSourceType): string {
  return I18nService.getMessage(SOURCE_LABEL_KEYS[source])
}

function resolveError(error: unknown): string {
  const key = error instanceof Error ? error.message : 'importFailed'
  return I18nService.getMessage(key)
}

async function handleFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  errorMessage = ''
  isBusy = true
  try {
    result = await ImportService.parseFile(file)
    rawText = ''
    step = 'preview'
  } catch (error) {
    errorMessage = resolveError(error)
  } finally {
    isBusy = false
    input.value = ''
  }
}

function handleParseText() {
  errorMessage = ''
  if (!rawText.trim()) {
    errorMessage = I18nService.getMessage('importPasteEmpty')
    return
  }
  try {
    result = ImportService.parse(rawText)
    step = 'preview'
  } catch (error) {
    errorMessage = resolveError(error)
  }
}

async function handleDetectCurrent() {
  errorMessage = ''
  isBusy = true
  try {
    result = await detectCurrentProxy()
    rawText = ''
    step = 'preview'
  } catch (error) {
    errorMessage = resolveError(error)
  } finally {
    isBusy = false
  }
}

async function handleCopyReport() {
  if (!result) return
  const { report } = result
  const lines = [
    `${I18nService.getMessage('importDetected', sourceLabel(report.source))}`,
    `Proxies: ${report.proxyCount}, Rules: ${report.ruleCount}`,
    ...report.warnings.map((w) => `[${w.level}] ${w.context}: ${w.message}`),
  ]
  try {
    await navigator.clipboard.writeText(lines.join('\n'))
    toastStore.show(I18nService.getMessage('importReportCopied'), 'success')
  } catch {
    toastStore.show(I18nService.getMessage('importReportCopyFailed'), 'error')
  }
}

async function handleBackup() {
  try {
    await SettingsWriter.backupSettings()
    backupDone = true
  } catch {
    errorMessage = I18nService.getMessage('backupFailed')
  }
}

async function handleConfirm() {
  if (!result) return
  errorMessage = ''
  isBusy = true
  try {
    committed = await ImportService.commit(result, strategy)
    await settingsStore.reconcileActiveProxy()
    await onImported()
    step = 'done'
  } catch (error) {
    errorMessage = resolveError(error)
  } finally {
    isBusy = false
  }
}

async function handleActivate() {
  if (!activatable?.id) return
  isBusy = true
  try {
    await settingsStore.setProxy(activatable.id, true)
    toastStore.show(`${I18nService.getMessage('proxyActivated', activatable.name)}`, 'success')
    await onImported()
    onClose()
  } catch (error) {
    errorMessage = resolveError(error)
  } finally {
    isBusy = false
  }
}

function handleBack() {
  step = 'input'
  result = null
  errorMessage = ''
}

let warnings = $derived(result?.report.warnings ?? [])
let skippedCount = $derived(warnings.filter((w) => w.level === 'skipped').length)
</script>

<Modal
  title={I18nService.getMessage('importTitle')}
  subtitle={I18nService.getMessage('importSubtitle')}
  titleId="import-dialog-title"
  size="lg"
  {onClose}
  closeTestId="import-close-btn"
>
  {#snippet icon()}
    <Upload size={18} />
  {/snippet}

  {#if step === 'input'}
    <Text as="p" size="sm" color="muted" classes="mb-4">
      {I18nService.getMessage('importInputHelp')}
    </Text>

    <!-- File upload + detect current browser proxy -->
    <div class="flex flex-wrap gap-2.5">
      <Button color="secondary" onclick={() => fileInput?.click()} data-testid="import-file-btn">
        {#snippet icon()}
          <FileText size={16} />
        {/snippet}
        {I18nService.getMessage('importChooseFile')}
      </Button>
      <Button
        color="secondary"
        onclick={handleDetectCurrent}
        disabled={isBusy}
        data-testid="import-detect-current-btn"
      >
        {#snippet icon()}
          <Radar size={16} />
        {/snippet}
        {I18nService.getMessage('importDetectCurrent')}
      </Button>
    </div>
    <input
      bind:this={fileInput}
      type="file"
      accept=".json,.bak,.pac,application/json,text/plain"
      onchange={handleFile}
      class="hidden"
      aria-label={I18nService.getMessage('importChooseFile')}
      data-testid="import-file-input"
    >

    <!-- Paste fallback -->
    <div class="mt-5">
      <label
        for="import-paste-input"
        class="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
      >
        {I18nService.getMessage('importPasteLabel')}
      </label>
      <textarea
        id="import-paste-input"
        bind:value={rawText}
        rows="6"
        placeholder={I18nService.getMessage('importPastePlaceholder')}
        class={cn(inputVariants({ size: 'md' }), 'font-mono text-xs')}
        data-testid="import-paste-input"
      ></textarea>
    </div>
  {:else if step === 'preview' && result}
    <!-- Summary -->
    <div
      class="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 mb-4"
    >
      <div class={cn(flexPatterns.centerVertical, 'gap-2 mb-1.5')}>
        <Check size={16} class="text-emerald-600 dark:text-emerald-400" />
        <Text size="sm" weight="semibold">
          {I18nService.getMessage('importDetected', sourceLabel(result.report.source))}
        </Text>
      </div>
      <Text as="p" size="xs" color="muted">
        {I18nService.getMessage('importSummary', [
          String(result.report.proxyCount),
          String(result.report.ruleCount),
        ])}
      </Text>
    </div>

    <!-- Warnings / skipped -->
    {#if warnings.length > 0}
      <div
        class="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-4 mb-4"
      >
        <div class={cn(flexPatterns.centerVertical, 'gap-2 mb-2')}>
          <AlertTriangle size={15} class="text-amber-600 dark:text-amber-400" />
          <Text size="xs" weight="semibold" classes="text-amber-800 dark:text-amber-300">
            {I18nService.getMessage('importWarningsTitle', [
              String(warnings.length),
              String(skippedCount),
            ])}
          </Text>
        </div>
        <ul class="space-y-1 max-h-40 overflow-y-auto">
          {#each warnings as warning, i (i)}
            <li class="text-xs text-amber-800 dark:text-amber-200">
              <span class="font-medium">{warning.context}:</span>
              {warning.message}
            </li>
          {/each}
        </ul>
        <div class="mt-3 flex justify-end">
          <Button
            color="ghost"
            variant="minimal"
            size="sm"
            onclick={handleCopyReport}
            data-testid="import-copy-report-btn"
          >
            {#snippet icon()}
              <Copy size={13} />
            {/snippet}
            {I18nService.getMessage('importCopyReport')}
          </Button>
        </div>
      </div>
    {/if}

    <!-- Strategy -->
    <fieldset class="mb-4 space-y-1.5">
      <legend class="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
        {I18nService.getMessage('importStrategyLabel')}
      </legend>
      <label class="flex items-center gap-2 cursor-pointer">
        <input
          type="radio"
          value="merge"
          bind:group={strategy}
          class="accent-blue-600"
          data-testid="import-strategy-merge"
        >
        <Text size="sm">{I18nService.getMessage('importStrategyMerge')}</Text>
      </label>
      <label class="flex items-center gap-2 cursor-pointer">
        <input
          type="radio"
          value="replace"
          bind:group={strategy}
          class="accent-blue-600"
          data-testid="import-strategy-replace"
        >
        <Text size="sm">{I18nService.getMessage('importStrategyReplace')}</Text>
      </label>
    </fieldset>

    <!-- Pre-import backup nudge -->
    <div
      class="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
    >
      <Text size="xs" color="muted">
        {backupDone
          ? I18nService.getMessage('importBackupDone')
          : I18nService.getMessage('importBackupHint')}
      </Text>
      <Button color="secondary" size="sm" onclick={handleBackup} data-testid="import-backup-btn">
        {#snippet icon()}
          <Download size={14} />
        {/snippet}
        {I18nService.getMessage('backupSettings')}
      </Button>
    </div>
  {:else if step === 'done'}
    <div class="text-center py-6">
      <div
        class="mx-auto w-11 h-11 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center mb-3"
      >
        <Check size={20} class="text-emerald-600 dark:text-emerald-400" />
      </div>
      <Text weight="semibold" classes="block mb-1">
        {I18nService.getMessage('importDoneTitle')}
      </Text>
      {#if result}
        <Text as="p" size="sm" color="muted">
          {I18nService.getMessage('importDoneSummary', String(result.report.proxyCount))}
        </Text>
      {/if}
      {#if activatable}
        <Text as="p" size="sm" color="muted" classes="mt-2">
          {I18nService.getMessage('importActivateHint')}
        </Text>
      {/if}
    </div>
  {/if}

  {#if errorMessage}
    <div
      class="mt-3 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/30 p-3"
      role="alert"
    >
      <Text as="p" size="xs" classes="text-red-700 dark:text-red-300 font-medium"
        >{errorMessage}</Text
      >
    </div>
  {/if}

  {#snippet footer()}
    {#if step === 'preview'}
      <Button color="ghost" onclick={handleBack} data-testid="import-back-btn">
        {I18nService.getMessage('back')}
      </Button>
      <Button
        color="primary"
        onclick={handleConfirm}
        disabled={isBusy}
        data-testid="import-confirm-btn"
      >
        {I18nService.getMessage('importConfirmBtn')}
      </Button>
    {:else if step === 'done'}
      {#if activatable}
        <Button color="ghost" onclick={onClose} data-testid="import-done-btn">
          {I18nService.getMessage('done')}
        </Button>
        <Button
          color="primary"
          onclick={handleActivate}
          disabled={isBusy}
          data-testid="import-activate-btn"
        >
          {#snippet icon()}
            <Power size={15} />
          {/snippet}
          {I18nService.getMessage('importActivateBtn', activatable.name)}
        </Button>
      {:else}
        <Button color="primary" onclick={onClose} data-testid="import-done-btn">
          {I18nService.getMessage('done')}
        </Button>
      {/if}
    {:else}
      <Button color="ghost" onclick={onClose}>{I18nService.getMessage('cancel')}</Button>
      <Button
        color="primary"
        onclick={handleParseText}
        disabled={isBusy}
        data-testid="import-parse-btn"
      >
        {I18nService.getMessage('importPreviewBtn')}
      </Button>
    {/if}
  {/snippet}
</Modal>
