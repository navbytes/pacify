/**
 * Centralized theme configuration for consistent color usage across components
 */

// Color intent mappings
export const colors = {
  // Primary brand colors
  primary: {
    light: 'bg-blue-50 dark:bg-blue-950/40',
    base: 'bg-blue-600 dark:bg-blue-600',
    hover: 'hover:bg-blue-700 dark:hover:bg-blue-500',
    text: 'text-blue-600 dark:text-blue-400',
    border: 'border-blue-200 dark:border-blue-800/70',
    borderLeft: 'border-l-blue-600 dark:border-l-blue-500',
    ring: 'ring-blue-500 dark:ring-blue-400',
  },

  // Status colors
  success: {
    light: 'bg-emerald-50 dark:bg-emerald-950/40',
    base: 'bg-emerald-600 dark:bg-emerald-600',
    hover: 'hover:bg-emerald-700 dark:hover:bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-400',
    border: 'border-emerald-200 dark:border-emerald-800/60',
    borderLeft: 'border-l-emerald-500 dark:border-l-emerald-400',
  },

  warning: {
    light: 'bg-amber-50 dark:bg-amber-950/40',
    base: 'bg-amber-600 dark:bg-amber-600',
    hover: 'hover:bg-amber-700 dark:hover:bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
    border: 'border-amber-200 dark:border-amber-800/60',
    borderLeft: 'border-l-amber-500 dark:border-l-amber-400',
  },

  danger: {
    light: 'bg-red-50 dark:bg-red-950/40',
    base: 'bg-red-600 dark:bg-red-600',
    hover: 'hover:bg-red-700 dark:hover:bg-red-500',
    text: 'text-red-600 dark:text-red-400',
    border: 'border-red-200 dark:border-red-800/60',
    borderLeft: 'border-l-red-500 dark:border-l-red-400',
  },

  info: {
    light: 'bg-blue-50 dark:bg-blue-950/40',
    base: 'bg-blue-600 dark:bg-blue-600',
    hover: 'hover:bg-blue-700 dark:hover:bg-blue-500',
    text: 'text-blue-600 dark:text-blue-400',
    border: 'border-blue-200 dark:border-blue-800/60',
  },

  // UI colors
  background: {
    default: 'bg-white dark:bg-slate-900',
    elevated: 'bg-white dark:bg-slate-900',
    muted: 'bg-slate-100/70 dark:bg-slate-800/60',
    hover: 'hover:bg-slate-50 dark:hover:bg-slate-800/70',
    active: 'bg-blue-50/50 dark:bg-blue-950/30',
    inactive: 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70',
  },

  text: {
    default: 'text-slate-900 dark:text-slate-50',
    muted: 'text-slate-600 dark:text-slate-400',
    subtle: 'text-slate-500 dark:text-slate-400',
    inverse: 'text-white dark:text-slate-900',
  },

  border: {
    default: 'border-slate-200 dark:border-slate-800',
    muted: 'border-slate-100 dark:border-slate-800/70',
    strong: 'border-slate-300 dark:border-slate-700',
  },

  // Icon/decorative colors
  icon: {
    default: 'text-slate-600 dark:text-slate-300',
    muted: 'text-slate-400 dark:text-slate-500',
    primary: 'text-blue-600 dark:text-blue-400',
  },

  // Interactive states
  interactive: {
    hover: 'hover:bg-slate-100 dark:hover:bg-slate-800',
    active: 'active:bg-slate-200 dark:active:bg-slate-700',
    focus:
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:focus-visible:ring-blue-400 focus-visible:ring-offset-1',
    disabled: 'opacity-50 cursor-not-allowed',
  },
}

// Semantic color mappings for specific use cases
export const semantic = {
  card: {
    default: cn(colors.background.default, colors.border.default),
    active: cn(colors.background.active, colors.primary.borderLeft),
    inactive: cn(colors.background.inactive, 'border-l-slate-300 dark:border-l-slate-700'),
    hover: cn(colors.background.hover, 'border', colors.border.default),
  },

  button: {
    primary: cn(colors.primary.base, colors.primary.hover, 'text-white'),
    secondary: cn(
      'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700',
      'hover:bg-slate-50 dark:hover:bg-slate-700/80',
      colors.text.default
    ),
    danger: cn(colors.danger.base, colors.danger.hover, 'text-white'),
    ghost: cn('bg-transparent', colors.interactive.hover, colors.text.default),
  },

  input: {
    default: cn(colors.background.default, colors.border.strong, colors.text.default),
    focus: cn(colors.interactive.focus),
    error: cn(colors.danger.border, colors.danger.text),
  },

  badge: {
    primary: cn(colors.primary.light, colors.primary.text),
    success: cn(colors.success.light, colors.success.text),
    warning: cn(colors.warning.light, colors.warning.text),
    danger: cn(colors.danger.light, colors.danger.text),
    neutral: cn('bg-slate-100 dark:bg-slate-800', colors.text.muted),
  },
}

// Shadow presets
export const shadows = {
  sm: 'shadow-sm',
  md: 'shadow-md',
  lg: 'shadow-lg',
  xl: 'shadow-xl',
  card: 'shadow-sm hover:shadow-md transition-shadow',
  dropdown: 'shadow-lg',
}

// Border radius presets
export const radius = {
  none: 'rounded-none',
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  full: 'rounded-full',
}

// Spacing presets
export const spacing = {
  compact: {
    padding: 'p-2',
    gap: 'gap-2',
    margin: 'm-2',
  },
  normal: {
    padding: 'p-4',
    gap: 'gap-4',
    margin: 'm-4',
  },
  spacious: {
    padding: 'p-6',
    gap: 'gap-6',
    margin: 'm-6',
  },
}

// Animation/transition presets
export const transitions = {
  fast: 'transition-all duration-150 ease-in-out',
  normal: 'transition-all duration-200 ease-in-out',
  slow: 'transition-all duration-300 ease-in-out',
  colors: 'transition-colors duration-200',
  transform: 'transition-transform duration-200',
  opacity: 'transition-opacity duration-200',
}

// Import cn utility
import { cn } from './cn'
