/**
 * Reusable class patterns for common UI elements
 * These patterns encapsulate frequently used class combinations
 *
 * Note: AutoProxy-specific variants are in ./classPatterns/autoProxy.ts
 */

import { tv } from 'tailwind-variants'
import { cn } from './cn'
import { colors, radius, shadows, transitions } from './theme'

export type { VariantProps } from 'tailwind-variants'

// ============================================================================
// STATIC PATTERNS (Simple string-based patterns for common utilities)
// ============================================================================

/**
 * Flex layout patterns - commonly used flex combinations
 */
export const flexPatterns = {
  center: 'flex items-center justify-center',
  centerVertical: 'flex items-center',
  centerHorizontal: 'flex justify-center',
  between: 'flex items-center justify-between',
  start: 'flex items-start',
  end: 'flex items-end justify-end',
  col: 'flex flex-col',
  colCenter: 'flex flex-col items-center justify-center',
  colStart: 'flex flex-col items-start',
  wrap: 'flex flex-wrap',
}

/**
 * Drag and drop patterns
 */
export const dragPatterns = {
  draggable: cn('cursor-grab', transitions.normal, 'active:cursor-grabbing'),
  dragging: cn('opacity-40', 'scale-95', 'shadow-lg'),
  dropZone: cn('relative border-2 border-dashed border-transparent', transitions.normal),
  dropZoneActive: cn(
    'border-blue-500',
    'bg-linear-to-br from-blue-50/50 to-blue-100/50 dark:from-blue-950/20 dark:to-blue-900/20',
    'scale-[1.01]',
    'shadow-lg shadow-blue-500/20'
  ),
}

/**
 * Empty state patterns
 */
export const emptyStatePatterns = {
  container: cn(flexPatterns.colCenter, 'px-4 py-12 text-center'),
  icon: cn(colors.icon.muted, 'mb-4'),
  title: cn('text-lg font-semibold mb-2', colors.text.default),
  description: cn('text-sm max-w-md mb-6', colors.text.muted),
}

/**
 * Badge patterns - kept for backward compatibility (used in ScriptItem)
 */
export const badgePatterns = {
  base: cn('inline-flex items-center gap-1', 'px-2.5 py-0.5', radius.full, 'text-xs font-medium'),
}

// ============================================================================
// TV VARIANTS (Type-safe component variants using tailwind-variants)
// ============================================================================

/**
 * Button variants with type-safe props
 */
export const buttonVariants = tv({
  base: 'inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
  variants: {
    intent: {
      primary: '',
      secondary: '',
      success: '',
      error: '',
      info: '',
      ghost: '',
    },
    variant: {
      solid: '',
      minimal: '',
    },
    size: {
      sm: `h-8 px-3 text-xs ${radius.lg}`,
      md: `h-9 px-3.5 text-sm ${radius.lg}`,
      lg: `h-10 px-5 text-sm ${radius.lg}`,
    },
    fullWidth: {
      true: 'w-full',
      false: '',
    },
  },
  compoundVariants: [
    // Solid Primary
    {
      intent: 'primary',
      variant: 'solid',
      class: cn(
        'bg-blue-600 text-white hover:bg-blue-700',
        'dark:bg-blue-600 dark:hover:bg-blue-500',
        'focus-visible:ring-blue-500',
        'shadow-xs'
      ),
    },
    // Minimal Primary
    {
      intent: 'primary',
      variant: 'minimal',
      class: cn(
        'text-blue-600 hover:text-blue-700 hover:bg-blue-50',
        'dark:text-blue-400 dark:hover:text-blue-300 dark:hover:bg-blue-950/40',
        'focus-visible:ring-blue-500'
      ),
    },
    // Solid Secondary (crisp bordered neutral surface)
    {
      intent: 'secondary',
      variant: 'solid',
      class: cn(
        'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 hover:text-slate-900',
        'dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700/80 dark:hover:text-white',
        'focus-visible:ring-slate-400',
        'shadow-xs'
      ),
    },
    // Minimal Secondary
    {
      intent: 'secondary',
      variant: 'minimal',
      class: cn(
        'text-slate-600 hover:text-slate-900 hover:bg-slate-100',
        'dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800',
        'focus-visible:ring-slate-400'
      ),
    },
    // Solid Success
    {
      intent: 'success',
      variant: 'solid',
      class: cn(
        'bg-emerald-600 text-white hover:bg-emerald-700',
        'dark:bg-emerald-600 dark:hover:bg-emerald-500',
        'focus-visible:ring-emerald-500',
        'shadow-xs'
      ),
    },
    // Minimal Success
    {
      intent: 'success',
      variant: 'minimal',
      class: cn(
        'text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50',
        'dark:text-emerald-400 dark:hover:text-emerald-300 dark:hover:bg-emerald-950/40',
        'focus-visible:ring-emerald-500'
      ),
    },
    // Solid Error
    {
      intent: 'error',
      variant: 'solid',
      class: cn(
        'bg-red-600 text-white hover:bg-red-700',
        'dark:bg-red-600 dark:hover:bg-red-500',
        'focus-visible:ring-red-500',
        'shadow-xs'
      ),
    },
    // Minimal Error
    {
      intent: 'error',
      variant: 'minimal',
      class: cn(
        'text-red-600 hover:text-red-700 hover:bg-red-50',
        'dark:text-red-400 dark:hover:text-red-300 dark:hover:bg-red-950/40',
        'focus-visible:ring-red-500'
      ),
    },
    // Solid Info
    {
      intent: 'info',
      variant: 'solid',
      class: cn(
        'bg-blue-600 text-white hover:bg-blue-700',
        'dark:bg-blue-600 dark:hover:bg-blue-500',
        'focus-visible:ring-blue-500',
        'shadow-xs'
      ),
    },
    // Minimal Info
    {
      intent: 'info',
      variant: 'minimal',
      class: cn(
        'text-blue-600 hover:text-blue-700 hover:bg-blue-50',
        'dark:text-blue-400 dark:hover:text-blue-300 dark:hover:bg-blue-950/40',
        'focus-visible:ring-blue-500'
      ),
    },
    // Ghost (transparent background)
    {
      intent: 'ghost',
      class: cn(
        'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100',
        'dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800',
        'focus-visible:ring-blue-500'
      ),
    },
  ],
  defaultVariants: {
    intent: 'primary',
    variant: 'solid',
    size: 'md',
    fullWidth: false,
  },
})

/**
 * Input variants with type-safe props
 * Supports text inputs, textareas, and select elements
 */
export const inputVariants = tv({
  base: `w-full border ${transitions.colors} placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-50 dark:disabled:bg-slate-900`,
  variants: {
    state: {
      default: `${colors.background.default} ${colors.border.strong} ${colors.text.default} focus:ring-blue-500/20 focus:border-blue-500 dark:focus:border-blue-400`,
      error: `${colors.background.default} border-red-400 dark:border-red-500 ${colors.text.default} focus:ring-red-500/20 focus:border-red-500`,
      success: `${colors.background.default} border-emerald-400 dark:border-emerald-500 ${colors.text.default} focus:ring-emerald-500/20 focus:border-emerald-500`,
    },
    size: {
      sm: `px-2.5 py-1.5 text-xs ${radius.lg}`,
      md: `px-3 py-2 text-sm ${radius.lg}`,
      lg: `px-3.5 py-2.5 text-base ${radius.lg}`,
    },
    fullWidth: {
      true: 'w-full',
      false: 'w-auto',
    },
  },
  defaultVariants: {
    state: 'default',
    size: 'md',
    fullWidth: true,
  },
})

/**
 * Toast/Notification variants with type-safe props
 */
export const toastVariants = tv({
  base: `flex items-start gap-2.5 p-3.5 ${radius.xl} border ${shadows.lg} backdrop-blur-sm ${transitions.normal}`,
  variants: {
    intent: {
      success:
        'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200',
      error:
        'bg-white dark:bg-slate-900 border-red-200 dark:border-red-800/70 text-red-800 dark:text-red-200',
      warning:
        'bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200',
      info: 'bg-white dark:bg-slate-900 border-blue-200 dark:border-blue-800/70 text-blue-800 dark:text-blue-200',
    },
  },
  defaultVariants: {
    intent: 'info',
  },
})

/**
 * Modal/Dialog variants with type-safe props
 */
export const modalVariants = {
  overlay: tv({
    base: `fixed inset-0 z-50 backdrop-blur-[2px] ${transitions.opacity}`,
    variants: {
      variant: {
        default: 'bg-black/50 dark:bg-black/70',
        light: 'bg-black/30 dark:bg-black/50',
        heavy: 'bg-black/70 dark:bg-black/80',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }),
  content: tv({
    base: `relative w-full max-w-lg rounded-2xl ${colors.background.elevated} border ${colors.border.strong} shadow-2xl ${transitions.normal}`,
    variants: {
      size: {
        sm: 'max-w-md',
        md: 'max-w-lg',
        lg: 'max-w-2xl',
        xl: 'max-w-3xl',
        full: 'max-w-full mx-4',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  }),
  header: tv({
    base: `flex items-center justify-between gap-4 px-6 py-4 border-b ${colors.border.default}`,
  }),
  body: tv({
    base: 'px-6 py-5',
  }),
  footer: tv({
    base: `flex items-center justify-end gap-2 px-6 py-3.5 border-t ${colors.border.default} bg-slate-50/70 dark:bg-slate-900/60`,
  }),
}

/**
 * Tab component variants with type-safe props
 */
export const tabVariants = tv({
  base: 'group relative flex items-center justify-center gap-2 px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 h-8',
  variants: {
    active: {
      true: 'text-slate-900 dark:text-white bg-white dark:bg-slate-900 shadow-xs',
      false:
        'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/50 dark:hover:bg-slate-800/70',
    },
    disabled: {
      true: 'opacity-50 cursor-not-allowed hover:!text-slate-500 hover:!bg-transparent dark:hover:!text-slate-400',
      false: '',
    },
  },
  defaultVariants: {
    active: false,
    disabled: false,
  },
})

export const tabIconVariants = tv({
  base: 'flex items-center justify-center shrink-0 transition-colors duration-150',
  variants: {
    active: {
      true: 'text-blue-600 dark:text-blue-400',
      false:
        'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300',
    },
  },
  defaultVariants: {
    active: false,
  },
})

export const tabBadgeVariants = tv({
  base: 'ml-1.5 px-1.5 py-0.5 rounded-full text-xs font-semibold tabular-nums',
  variants: {
    active: {
      true: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
      false: 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
    },
  },
  defaultVariants: {
    active: false,
  },
})

/**
 * FlexGroup variants with type-safe props
 */
export const flexGroupVariants = tv({
  base: 'flex',
  variants: {
    direction: {
      horizontal: 'flex-row',
      vertical: 'flex-col',
    },
    childrenGap: {
      xxs: 'gap-1',
      xs: 'gap-2',
      sm: 'gap-3',
      md: 'gap-4',
      lg: 'gap-6',
      xl: 'gap-8',
      xxl: 'gap-10',
    },
    alignItems: {
      start: 'items-start',
      center: 'items-center',
      end: 'items-end',
      stretch: 'items-stretch',
      baseline: 'items-baseline',
    },
    justifyContent: {
      start: 'justify-start',
      center: 'justify-center',
      end: 'justify-end',
      between: 'justify-between',
      around: 'justify-around',
      evenly: 'justify-evenly',
    },
  },
  defaultVariants: {
    direction: 'horizontal',
    childrenGap: 'md',
    alignItems: 'center',
    justifyContent: 'start',
  },
})

/**
 * Text variants with type-safe props
 */
export const textVariants = tv({
  base: '',
  variants: {
    size: {
      xs: 'text-xs',
      sm: 'text-sm',
      base: 'text-base',
      lg: 'text-lg',
      xl: 'text-xl',
      '2xl': 'text-2xl',
      '3xl': 'text-3xl',
    },
    weight: {
      normal: 'font-normal',
      medium: 'font-medium',
      semibold: 'font-semibold',
      bold: 'font-bold',
    },
    color: {
      primary: colors.text.default,
      secondary: 'text-slate-700 dark:text-slate-300',
      muted: colors.text.muted,
      success: colors.success.text,
      error: colors.danger.text,
      info: colors.info.text,
      white: 'text-white',
      inherit: 'text-inherit',
    },
    truncate: {
      true: 'truncate',
      false: '',
    },
    italic: {
      true: 'italic',
      false: '',
    },
    underline: {
      true: 'underline',
      false: '',
    },
  },
  defaultVariants: {
    size: 'base',
    weight: 'normal',
    color: 'primary',
    truncate: false,
    italic: false,
    underline: false,
  },
})

/**
 * IconBadge variants with type-safe props
 */
export const iconBadgeVariants = tv({
  base: 'rounded-lg flex items-center justify-center',
  variants: {
    color: {
      blue: 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400',
      red: 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400',
      yellow: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400',
      green: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400',
      purple: 'bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400',
      orange: 'bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400',
      pink: 'bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400',
    },
    size: {
      sm: 'w-8 h-8',
      md: 'w-9 h-9',
      lg: 'w-14 h-14',
    },
  },
  defaultVariants: {
    color: 'blue',
    size: 'md',
  },
})

/**
 * LinkCard variants with type-safe props
 */
export const linkCardIconBadgeVariants = tv({
  base: 'transition-colors duration-150',
  variants: {
    color: {
      blue: 'group-hover:bg-blue-100 dark:group-hover:bg-blue-900/40',
      red: 'group-hover:bg-red-100 dark:group-hover:bg-red-900/40',
      yellow: 'group-hover:bg-amber-100 dark:group-hover:bg-amber-900/40',
      green: 'group-hover:bg-emerald-100 dark:group-hover:bg-emerald-900/40',
      purple: 'group-hover:bg-purple-100 dark:group-hover:bg-purple-900/40',
      orange: 'group-hover:bg-orange-100 dark:group-hover:bg-orange-900/40',
      pink: 'group-hover:bg-pink-100 dark:group-hover:bg-pink-900/40',
    },
  },
  defaultVariants: {
    color: 'blue',
  },
})

/**
 * LinkCard external link icon variants
 */
export const linkCardExternalIconVariants = tv({
  base: 'shrink-0 text-slate-400 dark:text-slate-500 transition-colors duration-150',
  variants: {
    color: {
      blue: 'group-hover:text-blue-600 dark:group-hover:text-blue-400',
      red: 'group-hover:text-red-600 dark:group-hover:text-red-400',
      yellow: 'group-hover:text-amber-600 dark:group-hover:text-amber-400',
      green: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400',
      purple: 'group-hover:text-purple-600 dark:group-hover:text-purple-400',
      orange: 'group-hover:text-orange-600 dark:group-hover:text-orange-400',
      pink: 'group-hover:text-pink-600 dark:group-hover:text-pink-400',
    },
  },
  defaultVariants: {
    color: 'blue',
  },
})

/**
 * SectionHeader variants — understated neutral styling across all tabs
 */
export const sectionHeaderIconVariants = tv({
  base: 'shrink-0 w-7 h-7 rounded-lg flex items-center justify-center',
  variants: {
    iconColor: {
      blue: 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400',
      purple: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
      slate: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
      pink: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
    },
  },
  defaultVariants: {
    iconColor: 'slate',
  },
})

export const sectionHeaderBorderVariants = tv({
  base: '',
  variants: {
    iconColor: {
      blue: 'border-slate-200 dark:border-slate-800',
      purple: 'border-slate-200 dark:border-slate-800',
      slate: 'border-slate-200 dark:border-slate-800',
      pink: 'border-slate-200 dark:border-slate-800',
    },
  },
  defaultVariants: {
    iconColor: 'slate',
  },
})

export const sectionHeaderBadgeVariants = tv({
  base: 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium tabular-nums',
  variants: {
    iconColor: {
      blue: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
      purple: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
      slate: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
      pink: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
    },
  },
  defaultVariants: {
    iconColor: 'slate',
  },
})

/**
 * ToggleSwitch track classes — sleek 40x22px track with crisp thumb
 */
export const toggleSwitchTrackClasses = cn(
  'block w-10 h-[22px] rounded-full transition-colors duration-150 ease-in-out relative',
  'bg-slate-300 dark:bg-slate-700',
  'hover:bg-slate-400/80 dark:hover:bg-slate-600',
  'peer-checked:bg-blue-600 dark:peer-checked:bg-blue-500',
  'peer-checked:hover:bg-blue-700 dark:peer-checked:hover:bg-blue-400',
  'before:absolute before:content-[""] before:h-[17px] before:w-[17px] before:left-[2.5px] before:top-[2.5px]',
  'before:bg-white before:rounded-full before:transition-transform before:duration-150 before:ease-in-out before:shadow-sm',
  'peer-checked:before:translate-x-[18px]',
  'peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2'
)

/**
 * Tooltip variants with type-safe props
 */
export const tooltipVariants = tv({
  base: 'absolute z-50 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-slate-700 rounded-md shadow-md whitespace-nowrap animate-fadeIn',
  variants: {
    position: {
      top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
      bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
      left: 'right-full top-1/2 -translate-y-1/2 mr-2',
      right: 'left-full top-1/2 -translate-y-1/2 ml-2',
    },
  },
  defaultVariants: {
    position: 'top',
  },
})

export const tooltipArrowVariants = tv({
  base: 'absolute w-0 h-0 border-4 border-transparent',
  variants: {
    position: {
      top: 'top-full left-1/2 -translate-x-1/2 border-t-slate-900 dark:border-t-slate-700',
      bottom: 'bottom-full left-1/2 -translate-x-1/2 border-b-slate-900 dark:border-b-slate-700',
      left: 'left-full top-1/2 -translate-y-1/2 border-l-slate-900 dark:border-l-slate-700',
      right: 'right-full top-1/2 -translate-y-1/2 border-r-slate-900 dark:border-r-slate-700',
    },
  },
  defaultVariants: {
    position: 'top',
  },
})

/**
 * LabelButton variants with type-safe props
 */
export const labelButtonVariants = tv({
  base: 'inline-flex items-center',
  variants: {
    intent: {
      primary: '',
      secondary: '',
      success: '',
      error: '',
      info: '',
    },
    variant: {
      base: 'py-2 px-4 rounded shadow focus:outline-none focus:ring-2 focus:ring-offset-2',
      minimal: 'focus:outline-none',
    },
  },
  compoundVariants: [
    {
      intent: 'primary',
      variant: 'base',
      class:
        'bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-300 dark:bg-blue-700 dark:hover:bg-blue-800',
    },
    {
      intent: 'primary',
      variant: 'minimal',
      class: 'text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-500',
    },
    {
      intent: 'secondary',
      variant: 'base',
      class:
        'bg-slate-200 text-black hover:bg-slate-300 focus:ring-slate-300 dark:text-white dark:bg-slate-700 dark:hover:bg-slate-800',
    },
    {
      intent: 'secondary',
      variant: 'minimal',
      class: 'text-slate-500 hover:text-slate-600 dark:text-slate-300 dark:hover:text-slate-200',
    },
    {
      intent: 'success',
      variant: 'base',
      class:
        'bg-green-500 text-white hover:bg-green-600 focus:ring-green-300 dark:bg-green-700 dark:hover:bg-green-800',
    },
    {
      intent: 'success',
      variant: 'minimal',
      class: 'text-green-500 hover:text-green-600 dark:text-green-400 dark:hover:text-green-500',
    },
    {
      intent: 'error',
      variant: 'base',
      class:
        'bg-red-500 text-white hover:bg-red-600 focus:ring-red-300 dark:bg-red-700 dark:hover:bg-red-800',
    },
    {
      intent: 'error',
      variant: 'minimal',
      class: 'text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-500',
    },
    {
      intent: 'info',
      variant: 'base',
      class:
        'bg-indigo-500 text-white hover:bg-indigo-600 focus:ring-indigo-300 dark:bg-indigo-700 dark:hover:bg-indigo-800',
    },
    {
      intent: 'info',
      variant: 'minimal',
      class:
        'text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 dark:hover:text-indigo-500',
    },
  ],
  defaultVariants: {
    intent: 'primary',
    variant: 'base',
  },
})

/**
 * LoadingSpinner variants with type-safe props
 */
export const loadingSpinnerVariants = tv({
  base: `animate-spin rounded-full border-2 border-t-transparent ${colors.primary.text}`,
  variants: {
    size: {
      sm: 'w-4 h-4',
      md: 'w-6 h-6',
      lg: 'w-8 h-8',
    },
  },
  defaultVariants: {
    size: 'md',
  },
})

/**
 * Form label variants for consistent label styling
 */
export const formLabelVariants = tv({
  base: 'block font-medium text-slate-700 dark:text-slate-300',
  variants: {
    size: {
      xs: 'text-xs',
      sm: 'text-sm',
      md: 'text-base',
    },
    spacing: {
      none: '',
      sm: 'mb-1',
      md: 'mb-2',
    },
  },
  defaultVariants: {
    size: 'sm',
    spacing: 'sm',
  },
})

/**
 * Search input container variants
 */
export const searchInputVariants = tv({
  slots: {
    wrapper: 'relative',
    iconWrapper: 'absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none',
    icon: 'text-slate-400 dark:text-slate-500',
    clearButton:
      'absolute inset-y-0 right-0 pr-2 flex items-center justify-center w-10 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-r-lg',
  },
})

/**
 * Checkbox with label variants
 */
export const checkboxLabelVariants = tv({
  slots: {
    wrapper: 'flex items-center gap-2',
    checkbox:
      'rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500 focus:ring-offset-0',
    label: 'text-sm text-slate-700 dark:text-slate-300',
  },
})

/**
 * Link card label text variants
 */
export const linkCardLabelVariants = tv({
  base: 'text-sm font-medium transition-colors',
  variants: {
    active: {
      true: 'text-blue-600 dark:text-blue-400',
      false:
        'text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400',
    },
  },
  defaultVariants: {
    active: false,
  },
})

// ============================================================================
// MODAL & OVERLAY VARIANTS
// ============================================================================

/**
 * Base overlay pattern for reusable overlays
 */
const baseOverlay = 'absolute inset-0'

// ============================================================================
// VIEW MODE & LAYOUT VARIANTS
// ============================================================================

/**
 * View mode container variants for grid/list layouts
 */
export const viewModeContainerVariants = tv({
  base: 'gap-4',
  variants: {
    viewMode: {
      grid: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
      list: 'flex flex-col',
    },
    pageType: {
      POPUP: 'flex flex-col',
      OPTIONS: '',
      QUICK_SWITCH: '',
    },
  },
  defaultVariants: {
    viewMode: 'grid',
    pageType: 'OPTIONS',
  },
})

/**
 * Script item card variants with view mode support
 * Note: Compound variants are intentionally NOT used here as they would duplicate
 * the behavior already defined in the simple variants above.
 */
export const scriptItemVariants = tv({
  base: cn(
    'group relative border-l-[3px] border-y border-r overflow-hidden transition-colors duration-150'
  ),
  variants: {
    pageType: {
      POPUP: 'p-2.5 rounded-xl',
      OPTIONS: 'p-4',
      QUICK_SWITCH: 'p-4',
    },
    viewMode: {
      grid: 'rounded-xl',
      list: 'rounded-xl',
    },
    isActive: {
      true: cn(
        colors.background.active,
        'border-y-blue-200 border-r-blue-200 dark:border-y-blue-800/70 dark:border-r-blue-800/70',
        'shadow-xs'
      ),
      false: cn(
        colors.background.default,
        'border-y-slate-200 border-r-slate-200 dark:border-y-slate-800 dark:border-r-slate-800',
        'shadow-xs hover:shadow-sm',
        'hover:border-y-slate-300 hover:border-r-slate-300 dark:hover:border-y-slate-700 dark:hover:border-r-slate-700'
      ),
    },
  },
  defaultVariants: {
    pageType: 'OPTIONS',
    viewMode: 'grid',
    isActive: false,
  },
})

/**
 * Gradient overlay for hover effects (retired — kept as no-op for compatibility)
 */
export const gradientOverlayVariants = tv({
  base: 'hidden',
  variants: {
    variant: {
      subtle: '',
      medium: '',
      strong: '',
    },
  },
  defaultVariants: {
    variant: 'subtle',
  },
})

/**
 * Shared drop zone color configurations — transparent at rest so proxy cards sit directly on the canvas
 */
const dropZoneColors = {
  blue: {
    section: 'border-transparent',
    overlay:
      'bg-blue-50/90 dark:bg-blue-950/85 border-2 border-dashed border-blue-400 dark:border-blue-500',
  },
  red: {
    section: 'border-transparent',
    overlay:
      'bg-red-50/90 dark:bg-red-950/85 border-2 border-dashed border-red-400 dark:border-red-500',
  },
  slate: {
    section: 'border-transparent',
    overlay:
      'bg-slate-100/90 dark:bg-slate-900/85 border-2 border-dashed border-slate-400 dark:border-slate-500',
  },
} as const

/**
 * Drop zone section variants — no outer white card box around the proxy grid
 */
export const dropZoneSectionVariants = tv({
  base: 'rounded-xl transition-colors duration-150',
  variants: {
    color: {
      blue: dropZoneColors.blue.section,
      red: dropZoneColors.red.section,
      slate: dropZoneColors.slate.section,
    },
  },
  defaultVariants: {
    color: 'blue',
  },
})

/**
 * Drop zone overlay variants (shown during drag)
 */
export const dropZoneOverlayVariants = tv({
  base: `${baseOverlay} flex items-center justify-center rounded-xl z-20`,
  variants: {
    color: {
      blue: dropZoneColors.blue.overlay,
      red: dropZoneColors.red.overlay,
      slate: dropZoneColors.slate.overlay,
    },
  },
  defaultVariants: {
    color: 'blue',
  },
})

/**
 * Icon button variants with toggle state — crisp 36x36px matching Button and SegmentedControl
 */
export const iconButtonVariants = tv({
  base: 'w-9 h-9 rounded-lg border transition-colors duration-150 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1',
  variants: {
    active: {
      true: 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700 text-blue-600 dark:text-blue-400',
      false:
        'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white shadow-xs',
    },
  },
  defaultVariants: {
    active: false,
  },
})

/**
 * Settings card variants — calm flat neutral surface
 */
export const settingsCardVariants = tv({
  slots: {
    wrapper:
      'relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs',
    background: 'hidden',
    accent: 'hidden',
    icon: 'w-9 h-9 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0',
  },
  variants: {
    color: {
      blue: {},
      green: {},
      purple: {},
      amber: {},
      emerald: {},
    },
    size: {
      md: {},
      sm: {},
    },
  },
  defaultVariants: {
    color: 'blue',
    size: 'md',
  },
})
