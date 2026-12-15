<script lang="ts">
import type { ExportFormat } from '@/services/export'
import { ExportService } from '@/services/export'
import { I18nService } from '@/services/i18n/i18nService'
import { settingsStore } from '@/stores/settingsStore'
import { toastStore } from '@/stores/toastStore'
import { cn } from '@/utils/cn'
import { Download } from '@/utils/icons'
import Button from './Button.svelte'
import Modal from './Modal.svelte'
import Text from './Text.svelte'

interface Props {
  onClose: () => void
}

let { onClose }: Props = $props()

let settings = $derived($settingsStore)
let format = $state<ExportFormat>('pacify')

// Exports serialize proxy credentials in plaintext — warn if any exist.
let hasCredentials = $derived(
  settings.proxyConfigs.some((c) => {
    const servers = [
      c.rules?.singleProxy,
      c.rules?.proxyForHttp,
      c.rules?.proxyForHttps,
      c.rules?.proxyForFtp,
      c.rules?.fallbackProxy,
    ]
    return servers.some((s) => s?.username || s?.password)
  })
)

const FORMATS: { id: ExportFormat; labelKey: string; descKey: string }[] = [
  { id: 'pacify', labelKey: 'exportFormatPacify', descKey: 'exportFormatPacifyDesc' },
  {
    id: 'switchyomega',
    labelKey: 'exportFormatSwitchyOmega',
    descKey: 'exportFormatSwitchyOmegaDesc',
  },
  { id: 'foxyproxy', labelKey: 'exportFormatFoxyProxy', descKey: 'exportFormatFoxyProxyDesc' },
]

function handleExport() {
  try {
    const artifact = ExportService.build(format, settings)
    ExportService.download(artifact)
    toastStore.show(I18nService.getMessage('exportSuccess'), 'success')
    onClose()
  } catch {
    toastStore.show(I18nService.getMessage('exportFailed'), 'error')
  }
}
</script>

<Modal
  title={I18nService.getMessage('exportTitle')}
  subtitle={I18nService.getMessage('exportSubtitle')}
  titleId="export-dialog-title"
  size="md"
  {onClose}
  closeTestId="export-close-btn"
  iconBgClass="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400"
>
  {#snippet icon()}
    <Download size={18} />
  {/snippet}

  <fieldset class="space-y-2">
    <legend class="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
      {I18nService.getMessage('exportFormatLabel')}
    </legend>
    {#each FORMATS as option (option.id)}
      {@const isSelected = format === option.id}
      <label
        class={cn(
          'flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors',
          isSelected
            ? 'border-blue-500 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
        )}
      >
        <input
          type="radio"
          value={option.id}
          bind:group={format}
          class="mt-0.5 accent-blue-600"
          data-testid="export-format-{option.id}"
        >
        <div>
          <Text size="sm" weight="medium" classes="block">
            {I18nService.getMessage(option.labelKey)}
          </Text>
          <Text as="p" size="xs" color="muted">{I18nService.getMessage(option.descKey)}</Text>
        </div>
      </label>
    {/each}
  </fieldset>

  {#if hasCredentials}
    <div
      class="mt-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-3"
    >
      <Text size="xs" classes="text-amber-800 dark:text-amber-300">
        {I18nService.getMessage('exportCredentialWarning')}
      </Text>
    </div>
  {/if}

  {#snippet footer()}
    <Button color="ghost" onclick={onClose}>{I18nService.getMessage('cancel')}</Button>
    <Button color="primary" onclick={handleExport} data-testid="export-confirm-btn">
      {#snippet icon()}
        <Download size={15} />
      {/snippet}
      {I18nService.getMessage('exportConfirmBtn')}
    </Button>
  {/snippet}
</Modal>
