<script lang="ts">
import type { Snippet } from 'svelte'
import { I18nService } from '@/services/i18n/i18nService'
import { flexPatterns, modalVariants } from '@/utils/classPatterns'
import { cn } from '@/utils/cn'
import { X } from '@/utils/icons'
import { modalFocus } from '@/utils/modalFocus'
import { colors } from '@/utils/theme'
import Button from './Button.svelte'

interface Props {
  title: string
  subtitle?: string
  titleId: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  onClose: () => void
  onKeydown?: (event: KeyboardEvent) => void
  testId?: string
  titleTestId?: string
  closeTestId?: string
  closeAriaLabel?: string
  iconBgClass?: string
  icon?: Snippet
  children: Snippet
  footer?: Snippet
  bodyClass?: string
  contentClass?: string
}

let {
  title,
  subtitle,
  titleId,
  size = 'md',
  onClose,
  onKeydown,
  testId,
  titleTestId,
  closeTestId,
  closeAriaLabel = I18nService.getMessage('close') || 'Close',
  iconBgClass = 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400',
  icon,
  children,
  footer,
  bodyClass = '',
  contentClass = '',
}: Props = $props()

function handleBackdropClick(event: MouseEvent) {
  if (event.target === event.currentTarget) {
    onClose()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (onKeydown) {
    onKeydown(event)
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    onClose()
  }
}
</script>

<div
  class={cn(modalVariants.overlay(), flexPatterns.center)}
  data-testid={testId}
  onclick={handleBackdropClick}
  onkeydown={handleKeydown}
  role="dialog"
  aria-modal="true"
  aria-labelledby={titleId}
  tabindex="-1"
>
  <div
    class={cn(
      modalVariants.content({ size }),
      'mx-4 animate-scale-in flex flex-col max-h-[90vh] overflow-hidden',
      contentClass
    )}
    use:modalFocus
    tabindex="-1"
  >
    <!-- Header -->
    <div class={cn(modalVariants.header(), 'shrink-0')}>
      <div class="flex items-center gap-3 min-w-0">
        {#if icon}
          <div
            class={cn(
              'shrink-0 w-9 h-9 rounded-lg flex items-center justify-center',
              iconBgClass
            )}
          >
            {@render icon()}
          </div>
        {/if}
        <div class="min-w-0">
          <h2
            id={titleId}
            class={cn('text-base font-semibold tracking-tight truncate', colors.text.default)}
            data-testid={titleTestId}
          >
            {title}
          </h2>
          {#if subtitle}
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{subtitle}</p>
          {/if}
        </div>
      </div>

      <Button
        type="button"
        onclick={onClose}
        color="ghost"
        variant="minimal"
        size="sm"
        aria-label={closeAriaLabel}
        classes="w-9 h-9 p-0 text-slate-400 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 shrink-0"
        data-testid={closeTestId}
      >
        {#snippet icon()}
          <X size={18} />
        {/snippet}
      </Button>
    </div>

    <!-- Body -->
    <div class={cn(modalVariants.body(), 'overflow-y-auto flex-1 min-h-0', bodyClass)}>
      {@render children()}
    </div>

    <!-- Footer -->
    {#if footer}
      <div class={cn(modalVariants.footer(), 'shrink-0')}>{@render footer()}</div>
    {/if}
  </div>
</div>
