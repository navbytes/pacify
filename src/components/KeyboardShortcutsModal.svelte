<script lang="ts">
import { I18nService } from '@/services/i18n/i18nService'
import { flexPatterns } from '@/utils/classPatterns'
import { cn } from '@/utils/cn'
import { Keyboard } from '@/utils/icons'
import Modal from './Modal.svelte'
import Text from './Text.svelte'

interface Props {
  open?: boolean
  onClose: () => void
}

let { open = $bindable(false), onClose }: Props = $props()

interface ShortcutGroup {
  titleKey: string
  titleFallback: string
  shortcuts: Array<{
    keys: string[]
    descriptionKey: string
    descriptionFallback: string
  }>
}

const shortcutGroups: ShortcutGroup[] = [
  {
    titleKey: 'shortcutsGroupGeneral',
    titleFallback: 'General',
    shortcuts: [
      {
        keys: ['Ctrl', 'N'],
        descriptionKey: 'shortcutNewProxy',
        descriptionFallback: 'Create new proxy configuration',
      },
      {
        keys: ['Ctrl', 'K'],
        descriptionKey: 'shortcutSearch',
        descriptionFallback: 'Open search',
      },
      {
        keys: ['Esc'],
        descriptionKey: 'shortcutCloseModal',
        descriptionFallback: 'Close current modal',
      },
      {
        keys: ['?'],
        descriptionKey: 'shortcutShowHelp',
        descriptionFallback: 'Show keyboard shortcuts',
      },
    ],
  },
  {
    titleKey: 'shortcutsGroupNavigation',
    titleFallback: 'Navigation',
    shortcuts: [
      {
        keys: ['Tab'],
        descriptionKey: 'shortcutNextElement',
        descriptionFallback: 'Move to next element',
      },
      {
        keys: ['Shift', 'Tab'],
        descriptionKey: 'shortcutPrevElement',
        descriptionFallback: 'Move to previous element',
      },
      {
        keys: ['Enter'],
        descriptionKey: 'shortcutActivate',
        descriptionFallback: 'Activate focused element',
      },
      {
        keys: ['Space'],
        descriptionKey: 'shortcutToggle',
        descriptionFallback: 'Toggle switches and checkboxes',
      },
    ],
  },
  {
    titleKey: 'shortcutsGroupProxyList',
    titleFallback: 'Proxy List',
    shortcuts: [
      {
        keys: ['1', '\u2013', '9'],
        descriptionKey: 'shortcutToggleQuickSwitch',
        descriptionFallback: 'Toggle Quick Switch proxies 1\u20139',
      },
    ],
  },
]

function getMessage(key: string, fallback: string): string {
  return I18nService.getMessage(key) || fallback
}

// Use Cmd on Mac, Ctrl on other platforms
const isMac = typeof navigator !== 'undefined' && navigator.platform.includes('Mac')
function formatKey(key: string): string {
  if (key === 'Ctrl') return isMac ? '\u2318' : 'Ctrl'
  if (key === 'Alt') return isMac ? '\u2325' : 'Alt'
  if (key === 'Shift') return '\u21E7'
  return key
}
</script>

{#if open}
  <Modal
    title={getMessage('keyboardShortcuts', 'Keyboard Shortcuts')}
    subtitle={getMessage('keyboardShortcutsDescription', 'Use these shortcuts to work faster')}
    titleId="shortcuts-title"
    size="lg"
    {onClose}
    closeAriaLabel={getMessage('close', 'Close')}
  >
    {#snippet icon()}
      <Keyboard size={18} />
    {/snippet}

    <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {#each shortcutGroups as group}
        <div>
          <Text
            as="h3"
            weight="semibold"
            size="xs"
            classes="mb-3 uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            {getMessage(group.titleKey, group.titleFallback)}
          </Text>
          <div class="space-y-1">
            {#each group.shortcuts as shortcut}
              <div class={cn(flexPatterns.between, 'gap-3 py-1.5')}>
                <Text as="span" color="muted" size="xs">
                  {getMessage(shortcut.descriptionKey, shortcut.descriptionFallback)}
                </Text>
                <div class={cn(flexPatterns.centerVertical, 'gap-1 shrink-0')}>
                  {#each shortcut.keys as key, i}
                    {#if i > 0}
                      <span class="text-slate-400 text-xs">+</span>
                    {/if}
                    <kbd
                      class="px-1.5 py-0.5 text-xs font-mono font-medium rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    >
                      {formatKey(key)}
                    </kbd>
                  {/each}
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/each}
    </div>

    {#snippet footer()}
      <div class="w-full text-center">
        <Text as="p" color="muted" size="xs">
          {getMessage('shortcutsTip', 'Press ? anywhere to show this help')}
        </Text>
      </div>
    {/snippet}
  </Modal>
{/if}
