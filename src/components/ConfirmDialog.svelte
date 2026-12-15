<script lang="ts">
import { I18nService } from '@/services/i18n/i18nService'
import { AlertTriangle } from '@/utils/icons'
import Button from './Button.svelte'
import Modal from './Modal.svelte'
import Text from './Text.svelte'

interface Props {
  open?: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'warning' | 'info'
  onConfirm: () => void
  onCancel: () => void
}

let {
  open = $bindable(false),
  title,
  message,
  confirmLabel = I18nService.getMessage('confirm'),
  cancelLabel = I18nService.getMessage('cancel'),
  variant = 'danger',
  onConfirm,
  onCancel,
}: Props = $props()

function handleConfirm() {
  onConfirm()
  open = false
}

function handleCancel() {
  onCancel()
  open = false
}

const iconBgClass = $derived(
  variant === 'danger'
    ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
    : variant === 'warning'
      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
      : 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
)
</script>

{#if open}
  <Modal
    {title}
    titleId="dialog-title"
    size="sm"
    onClose={handleCancel}
    closeAriaLabel={I18nService.getMessage('closeDialog')}
    {iconBgClass}
  >
    {#snippet icon()}
      <AlertTriangle size={18} />
    {/snippet}

    <Text as="p" size="sm" color="muted" classes="whitespace-pre-line">{message}</Text>

    {#snippet footer()}
      <Button color="ghost" onclick={handleCancel}>{cancelLabel}</Button>
      <Button
        color={variant === 'danger' ? 'error' : 'primary'}
        onclick={handleConfirm}
        data-testid="confirm-dialog-confirm-button"
      >
        {confirmLabel}
      </Button>
    {/snippet}
  </Modal>
{/if}
