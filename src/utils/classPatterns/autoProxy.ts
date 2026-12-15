/**
 * AutoProxy-specific class patterns
 * Flattened to match the unified calm utility design system across PACify
 * (neutral surfaces, crisp 1px borders, restrained semantic accents, zero decorative blurs).
 */

import { tv } from 'tailwind-variants'

/**
 * Section card variants for AutoProxy panels
 */
export const gradientSectionVariants = tv({
  slots: {
    wrapper: 'relative rounded-xl',
    background: 'hidden',
    accentBar: 'hidden',
    content: 'relative p-4 border rounded-xl bg-white dark:bg-slate-900',
    decorativeBlur: 'hidden',
  },
  variants: {
    color: {
      purple: {
        content: 'border-slate-200 dark:border-slate-800',
      },
      blue: {
        content: 'border-slate-200 dark:border-slate-800',
      },
      cyan: {
        content: 'border-slate-200 dark:border-slate-800',
      },
      teal: {
        content: 'border-slate-200 dark:border-slate-800',
      },
      amber: {
        content: 'border-slate-200 dark:border-slate-800',
      },
      orange: {
        content: 'border-slate-200 dark:border-slate-800',
      },
      slate: {
        content: 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40',
      },
      red: {
        content: 'border-red-200 dark:border-red-800/70 bg-red-50/80 dark:bg-red-950/30',
      },
      green: {
        content:
          'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/30',
      },
    },
    rounded: {
      xl: {
        wrapper: 'rounded-xl',
        content: 'rounded-xl',
      },
      '2xl': {
        wrapper: 'rounded-xl',
        content: 'rounded-xl',
      },
    },
    accentHeight: {
      thin: {},
      normal: {},
    },
  },
  defaultVariants: {
    color: 'slate',
    rounded: 'xl',
    accentHeight: 'thin',
  },
})

/**
 * Flat tinted icon badge variants for section headers
 */
export const gradientIconBadgeVariants = tv({
  slots: {
    wrapper: 'relative shrink-0',
    badge: 'rounded-lg flex items-center justify-center',
  },
  variants: {
    color: {
      purple: { badge: 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400' },
      blue: { badge: 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400' },
      cyan: { badge: 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400' },
      teal: { badge: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300' },
      amber: { badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400' },
      orange: { badge: 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400' },
      slate: { badge: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300' },
      green: {
        badge: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400',
      },
      red: { badge: 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400' },
    },
    size: {
      sm: { badge: 'w-7 h-7' },
      md: { badge: 'w-8 h-8' },
      lg: { badge: 'w-9 h-9' },
    },
  },
  defaultVariants: {
    color: 'slate',
    size: 'sm',
  },
})

/**
 * Selection card variants for pattern type selectors
 */
export const selectionCardVariants = tv({
  base: 'relative p-3 rounded-xl border transition-colors duration-150 text-left group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
  variants: {
    selected: {
      true: 'border-blue-500 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/40',
      false:
        'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/70 dark:hover:bg-slate-800/60',
    },
  },
  defaultVariants: {
    selected: false,
  },
})

/**
 * Kept for backwards compatibility — selection cards now use crisp neutral/blue tokens instead of inline gradients
 */
export const selectionCardGradients: Record<string, { from: string; to: string }> = {
  purple: { from: '#2563eb', to: '#2563eb' },
  blue: { from: '#2563eb', to: '#2563eb' },
  orange: { from: '#2563eb', to: '#2563eb' },
  green: { from: '#059669', to: '#059669' },
  red: { from: '#dc2626', to: '#dc2626' },
  cyan: { from: '#2563eb', to: '#2563eb' },
  amber: { from: '#d97706', to: '#d97706' },
  teal: { from: '#2563eb', to: '#2563eb' },
}

/**
 * Unified input variants matching inputVariants across the rest of the app
 */
export const formInputVariants = tv({
  base: 'w-full px-3 py-2 bg-white dark:bg-slate-900 border rounded-lg text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors duration-150 focus:outline-none focus:ring-2',
  variants: {
    state: {
      default:
        'border-slate-300 dark:border-slate-700 focus:ring-blue-500/20 focus:border-blue-500 dark:focus:border-blue-400',
      error: 'border-red-400 dark:border-red-500 focus:ring-red-500/20 focus:border-red-500',
      success:
        'border-emerald-400 dark:border-emerald-500 focus:ring-emerald-500/20 focus:border-emerald-500',
      purple:
        'border-slate-300 dark:border-slate-700 focus:ring-blue-500/20 focus:border-blue-500 dark:focus:border-blue-400',
      teal: 'border-slate-300 dark:border-slate-700 focus:ring-blue-500/20 focus:border-blue-500 dark:focus:border-blue-400',
      cyan: 'border-slate-300 dark:border-slate-700 focus:ring-blue-500/20 focus:border-blue-500 dark:focus:border-blue-400',
    },
    variant: {
      default: '',
      mono: 'font-mono',
    },
  },
  defaultVariants: {
    state: 'default',
    variant: 'default',
  },
})

/**
 * Inner content wrapper for nested form blocks
 */
export const sectionInnerContentVariants = tv({
  base: 'rounded-xl p-3.5 border',
  variants: {
    color: {
      blue: 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800',
      amber: 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800',
      cyan: 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800',
      slate: 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800',
    },
  },
  defaultVariants: {
    color: 'slate',
  },
})

/**
 * Rule list item variants for AutoProxy rules
 */
export const ruleListItemVariants = tv({
  slots: {
    wrapper:
      'group relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-colors duration-150 hover:border-slate-300 dark:hover:border-slate-700',
    background: 'hidden',
    accentBar: 'absolute left-0 top-0 bottom-0 w-[3px] transition-opacity duration-150',
    content: 'relative px-3.5 py-3 pl-4',
    dragHandle:
      'cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 dark:text-slate-600 dark:hover:text-slate-300 transition-colors',
    priorityBadge:
      'shrink-0 w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center tabular-nums',
    patternCode:
      'text-xs font-mono font-medium text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md truncate max-w-xs border border-slate-200 dark:border-slate-700',
    actions: 'flex items-center gap-1',
  },
  variants: {
    enabled: {
      true: {},
      false: { wrapper: 'opacity-55' },
    },
    dragging: {
      true: { wrapper: 'ring-2 ring-blue-500 shadow-md' },
      false: {},
    },
    orphaned: {
      true: {
        wrapper: 'border-amber-300 dark:border-amber-700',
      },
      false: {},
    },
  },
  defaultVariants: {
    enabled: true,
    dragging: false,
    orphaned: false,
  },
})

/**
 * Match type badge subtle tinted colors
 */
export const matchTypeBadgeGradients: Record<string, string> = {
  wildcard: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  exact: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  regex: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  cidr: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
}

/**
 * Match type badge variants
 */
export const matchTypeBadgeVariants = tv({
  base: 'inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium',
})

/**
 * Proxy type icon wrapper variants
 */
export const proxyTypeIconVariants = tv({
  base: 'p-1 rounded-md',
  variants: {
    type: {
      direct: 'bg-emerald-50 dark:bg-emerald-950/40',
      inline: 'bg-blue-50 dark:bg-blue-950/40',
    },
  },
})

/**
 * Warning badge variants for orphaned rules
 */
export const warningBadgeVariants = tv({
  base: 'inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md',
  variants: {
    color: {
      amber: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40',
      red: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40',
    },
  },
  defaultVariants: {
    color: 'amber',
  },
})

/**
 * Empty state card variants
 */
export const emptyStateCardVariants = tv({
  slots: {
    wrapper:
      'relative overflow-hidden rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 p-8',
    background: 'hidden',
    content: 'relative text-center',
    iconWrapper:
      'inline-flex p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 mb-3',
    title: 'text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1',
    description: 'text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mb-4',
  },
  variants: {
    color: {
      purple: {},
      blue: {},
      slate: {},
    },
  },
  defaultVariants: {
    color: 'slate',
  },
})

/**
 * Basic settings card variants for modal forms
 */
export const settingsCardVariants = tv({
  base: 'relative p-4 rounded-xl border',
  variants: {
    color: {
      slate: 'bg-slate-50/80 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800',
      blue: 'bg-slate-50/80 dark:bg-slate-800/40 border-blue-200 dark:border-blue-800/70',
    },
  },
  defaultVariants: {
    color: 'slate',
  },
})
