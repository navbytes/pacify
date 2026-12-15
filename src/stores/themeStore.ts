import { writable } from 'svelte/store'

export type Theme = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'theme-preference'

function getSystemTheme(): 'light' | 'dark' {
  // Runtime check for browser environment
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyTheme(theme: Theme) {
  // Runtime check for browser environment
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return
  }

  const effectiveTheme = theme === 'system' ? getSystemTheme() : theme

  if (effectiveTheme === 'dark') {
    document.documentElement.classList.add('dark')
  } else {
    document.documentElement.classList.remove('dark')
  }
}

function createThemeStore() {
  const { subscribe, set } = writable<Theme>('system')

  // Store references for cleanup
  let mediaQuery: MediaQueryList | null = null
  let themeChangeHandler: ((e: MediaQueryListEvent) => void) | null = null

  // Load theme from storage on initialization
  async function initialize() {
    try {
      const result = await chrome.storage.local.get(STORAGE_KEY)
      const savedTheme = (result[STORAGE_KEY] as Theme) || 'system'
      set(savedTheme)
      applyTheme(savedTheme)
    } catch (error) {
      console.error('Failed to load theme preference:', error)
      // Fallback to system theme
      set('system')
      applyTheme('system')
    }
  }

  // Listen for system theme changes (only in browser contexts)
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    themeChangeHandler = () => {
      // Re-apply theme when system preference changes
      // Read current value directly without creating a new subscription
      let currentTheme: Theme = 'system'
      const unsubscribe = subscribe((value) => {
        currentTheme = value
      })
      unsubscribe()
      if (currentTheme === 'system') {
        applyTheme('system')
      }
    }
    mediaQuery.addEventListener('change', themeChangeHandler)
  }

  return {
    subscribe,
    /**
     * Synchronously apply the OS prefers-color-scheme fallback before initial mount
     * so pages paint immediately without awaiting chrome.storage.local.
     */
    applySystemFallback: () => {
      applyTheme('system')
    },
    setTheme: async (theme: Theme) => {
      try {
        await chrome.storage.local.set({ [STORAGE_KEY]: theme })
        set(theme)
        applyTheme(theme)
      } catch (error) {
        console.error('Failed to save theme preference:', error)
        throw error
      }
    },
    initialize,
    // Cleanup function to remove event listener (useful for testing and SSR)
    cleanup: () => {
      if (mediaQuery && themeChangeHandler) {
        mediaQuery.removeEventListener('change', themeChangeHandler)
        mediaQuery = null
        themeChangeHandler = null
      }
    },
  }
}

export const themeStore = createThemeStore()
