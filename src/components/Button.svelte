<script lang="ts">
import type { Snippet } from 'svelte'
import { buttonVariants } from '@/utils/classPatterns'
import { cn } from '@/utils/cn'

type GradientColor = 'blue' | 'purple' | 'orange' | 'green' | 'red' | 'cyan'

interface Props {
  classes?: string
  color?: 'primary' | 'secondary' | 'success' | 'error' | 'info' | 'ghost'
  variant?: 'solid' | 'minimal' | 'gradient'
  gradient?: GradientColor
  minimal?: boolean
  size?: 'sm' | 'md' | 'lg'
  fullWidth?: boolean
  icon?: Snippet
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
  form?: string
  onclick?: (event: MouseEvent) => void
  children?: Snippet
  'aria-label'?: string
  'aria-selected'?: 'true' | 'false'
  'data-testid'?: string
  role?: string
}

const {
  classes = '',
  color = 'primary',
  variant = undefined,
  gradient = undefined,
  minimal = false,
  size = 'md',
  fullWidth = false,
  icon = undefined,
  disabled = false,
  type = 'button',
  form = undefined,
  onclick = undefined,
  children = undefined,
  'aria-label': ariaLabel,
  'aria-selected': ariaSelected,
  'data-testid': dataTestId,
  role,
}: Props = $props()

// Support both `minimal` prop and `variant` prop for backwards compatibility.
// Legacy `variant="gradient"` maps cleanly onto the unified solid button style so
// every primary CTA shares one crisp, calm visual language.
const computedVariant = $derived<'solid' | 'minimal'>(
  variant === 'minimal' || (variant === undefined && minimal) ? 'minimal' : 'solid'
)

const computedIntent = $derived.by(() => {
  if (variant === 'gradient' && gradient) {
    if (gradient === 'red') return 'error' as const
    if (gradient === 'green') return 'success' as const
    return 'primary' as const
  }
  return color
})

const combinedClasses = $derived(
  cn(
    buttonVariants({
      intent: computedIntent,
      variant: computedVariant,
      size,
      fullWidth,
    }),
    // Keep icon-only minimal buttons square and comfortably clickable
    computedVariant === 'minimal' && !children && 'px-0 w-9',
    classes
  )
)
</script>

<!-- biome-ignore lint/a11y/useAriaPropsSupportedByRole: aria-selected is forwarded only by callers that render this generic Button as role=option/tab; Svelte omits the attribute when ariaSelected is undefined -->
<button
  {type}
  {form}
  class={cn(combinedClasses, 'group')}
  {disabled}
  onclick={(e) => {
    if (onclick) onclick(e)
  }}
  aria-label={ariaLabel}
  aria-selected={ariaSelected}
  data-testid={dataTestId}
  {role}
>
  {#if icon}
    <span class="shrink-0"> {@render icon()} </span>
  {/if}
  {@render children?.()}
</button>
