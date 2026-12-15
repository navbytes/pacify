<script lang="ts">
import type { ComponentType } from 'svelte'
import {
  linkCardExternalIconVariants,
  linkCardIconBadgeVariants,
  linkCardLabelVariants,
} from '@/utils/classPatterns'
import { ExternalLink } from '@/utils/icons'
import FlexGroup from './FlexGroup.svelte'
import IconBadge from './IconBadge.svelte'

interface Props {
  href: string
  icon: ComponentType
  label: string
  color?: 'blue' | 'red' | 'yellow' | 'green' | 'purple' | 'orange' | 'pink'
  target?: string
  rel?: string
}

let {
  href,
  icon,
  label,
  color = 'blue',
  target = '_blank',
  rel = 'noopener noreferrer',
}: Props = $props()
</script>

<!-- biome-ignore lint/a11y/useValidAnchor: href is provided via Svelte's {href} attribute shorthand (which Biome's own formatter enforces over href={href}); the linter just doesn't recognize the shorthand as a href attribute -->
<a {href} {target} {rel} class="group block">
  <div
    class="relative overflow-hidden rounded-xl transition-colors duration-150 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900 shadow-xs"
  >
    <div class="relative p-3.5">
      <FlexGroup childrenGap="sm" alignItems="center">
        <IconBadge {icon} {color} size="md" classes={linkCardIconBadgeVariants({ color })} />
        <div class="flex-1 min-w-0">
          <div class={linkCardLabelVariants()}>{label}</div>
        </div>
        <ExternalLink size={15} class={linkCardExternalIconVariants({ color })} />
      </FlexGroup>
    </div>
  </div>
</a>
