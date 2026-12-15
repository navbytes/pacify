<script lang="ts">
import Cable from 'lucide-svelte/icons/cable'
import Check from 'lucide-svelte/icons/check'
import Plus from 'lucide-svelte/icons/plus'
import Settings from 'lucide-svelte/icons/settings'
import AlertTriangle from 'lucide-svelte/icons/triangle-alert'
import { onMount } from 'svelte'
import Button from '@/components/Button.svelte'
import EmptyState from '@/components/EmptyState.svelte'
import Text from '@/components/Text.svelte'
import Tooltip from '@/components/Tooltip.svelte'
import { ChromeService } from '@/services/chrome'
import { I18nService } from '@/services/i18n/i18nService'
import { settingsStore } from '@/stores/settingsStore'
import { cn } from '@/utils/cn'
import { getProxyCardLabel, getProxyDescription } from '@/utils/proxyModeHelpers'

let settings = $derived($settingsStore)
let activeProxy = $derived(settings.proxyConfigs?.find((p) => p.isActive) || null)
let hasProxies = $derived((settings.proxyConfigs?.length || 0) > 0)
let isLoading = $state(true)
let controlWarning = $state<string | null>(null)
// Quick-switch proxies float to the top, matching the previous popup order.
let sortedProxies = $derived(
  [...(settings.proxyConfigs ?? [])].sort((a, b) =>
    a.quickSwitch === b.quickSwitch ? 0 : a.quickSwitch ? -1 : 1
  )
)

// Initialize settings via the lightweight popup path (skips storage migration
// and PBKDF2 credential decryption) and check Chrome's proxy control status.
onMount(() => {
  void (async () => {
    try {
      await settingsStore.initForPopup()
    } finally {
      isLoading = false
    }
  })()

  void (async () => {
    try {
      const proxyDetails = await ChromeService.getProxy()
      if (proxyDetails.levelOfControl === 'controlled_by_other_extensions') {
        controlWarning =
          I18nService.getMessage('proxyControlledByOther') ||
          'Proxy settings are controlled by another extension.'
      } else if (proxyDetails.levelOfControl === 'not_controllable') {
        controlWarning =
          I18nService.getMessage('proxyManagedByPolicy') ||
          "Proxy settings are managed by your organization's policy."
      }
    } catch {
      // Ignore probe failures in non-extension test harnesses
    }
  })()
})

function openSettings() {
  ChromeService.openOptionsPage()
}

function quickAddProxy() {
  ChromeService.openOptionsPage({ action: 'create' })
}

// Switching is a single selection (only one proxy can be active), so the popup
// is a radiogroup: picking a proxy activates it; picking "No proxy (direct)"
// turns the active one off. This makes the exclusive behavior honest, unlike
// independent toggles that silently flipped each other.
async function activate(id: string | undefined) {
  if (id) await settingsStore.setProxy(id, true)
}

async function goDirect() {
  if (activeProxy?.id) await settingsStore.setProxy(activeProxy.id, false)
}

function moveRadioFocus(event: KeyboardEvent, dir: number) {
  const current = event.currentTarget as HTMLElement
  const group = current.closest('[role="radiogroup"]')
  if (!group) return
  const radios = Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]'))
  const i = radios.indexOf(current)
  if (i === -1) return
  event.preventDefault()
  radios[(i + dir + radios.length) % radios.length]?.focus()
}

function onRadioKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowRight') moveRadioFocus(event, 1)
  else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') moveRadioFocus(event, -1)
}
</script>

<div class="min-w-80 w-96 max-w-full bg-white dark:bg-slate-900 flex flex-col">
  <!-- Header -->
  <header
    class="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800"
  >
    <div class="flex items-center gap-2 min-w-0">
      <img src="/icons/icon48.png" alt="" class="w-6 h-6 shrink-0">
      <div class="min-w-0 leading-tight">
        <h1 class="text-sm font-bold text-slate-900 dark:text-slate-50 tracking-tight truncate">
          PACify
        </h1>
      </div>
    </div>

    <div class="flex items-center gap-1">
      <Tooltip text={I18nService.getMessage('addNewProxy')} position="bottom">
        <Button
          minimal
          size="sm"
          color="ghost"
          classes="w-8 h-8 p-0"
          onclick={quickAddProxy}
          data-testid="add-proxy-btn"
        >
          {#snippet icon()}
            <Plus size={16} />
          {/snippet}
          <Text classes="sr-only">{I18nService.getMessage('addNewProxy')}</Text>
        </Button>
      </Tooltip>

      <Tooltip text={I18nService.getMessage('settings')} position="bottom">
        <Button
          minimal
          size="sm"
          color="ghost"
          classes="w-8 h-8 p-0"
          onclick={openSettings}
          data-testid="settings-btn"
        >
          {#snippet icon()}
            <Settings size={16} />
          {/snippet}
          <Text classes="sr-only">{I18nService.getMessage('settings')}</Text>
        </Button>
      </Tooltip>
    </div>
  </header>

  {#if controlWarning}
    <div
      class="px-4 py-2 flex items-start gap-2 text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-b border-amber-200 dark:border-amber-900/60"
      role="alert"
      data-testid="proxy-control-banner"
    >
      <AlertTriangle size={14} class="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
      <span class="leading-snug">{controlWarning}</span>
    </div>
  {/if}

  {#if !isLoading && hasProxies}
    <!-- Compact single-line status strip: glanceable without stealing vertical list space -->
    <div
      class={cn(
        'px-4 py-2 flex items-center justify-between gap-2 text-xs border-b border-slate-200 dark:border-slate-800',
        activeProxy
          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
          : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
      )}
      role="status"
      aria-live="polite"
    >
      <div class="flex items-center gap-2 min-w-0">
        {#if activeProxy}
          <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
          <span class="font-medium truncate">
            {I18nService.getMessage('statusConnected')}
            · {activeProxy.name}
          </span>
        {:else}
          <span class="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0"></span>
          <span class="font-medium truncate">
            {I18nService.getMessage('statusDisconnected')}
          </span>
        {/if}
      </div>
      {#if activeProxy}
        <button
          type="button"
          onclick={goDirect}
          class="text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline underline-offset-2 shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          {I18nService.getMessage('turnOff') || 'Turn off'}
        </button>
      {/if}
    </div>
  {/if}

  <!-- Main Content -->
  <main class="popup-scroll overflow-y-auto flex-1 px-3 pt-2.5">
    {#if isLoading}
      <div
        class="flex flex-col gap-2 py-2"
        role="status"
        aria-busy="true"
        data-testid="popup-loading"
      >
        <div class="h-12 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"></div>
        <div class="h-12 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"></div>
        <div class="h-10 rounded-xl bg-slate-100/70 dark:bg-slate-800/40 animate-pulse"></div>
      </div>
    {:else if hasProxies}
      <div
        role="radiogroup"
        aria-label={I18nService.getMessage('selectActiveProxy')}
        class="flex flex-col gap-1.5"
      >
        {#each sortedProxies as proxy (proxy.id)}
          <!-- biome-ignore lint/a11y/useSemanticElements: WAI-ARIA radiogroup option rendered as custom button -->
          <button
            type="button"
            role="radio"
            aria-checked={proxy.isActive}
            tabindex={proxy.isActive ? 0 : -1}
            data-testid="popup-proxy-row"
            onclick={() => activate(proxy.id)}
            onkeydown={onRadioKeydown}
            class={cn(
              'relative flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
              proxy.isActive
                ? 'border-blue-300 dark:border-blue-700 bg-blue-50/70 dark:bg-blue-950/40'
                : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-200 dark:hover:border-slate-700/80'
            )}
          >
            <span
              class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/10 dark:ring-white/10"
              style="background-color: {proxy.color}"
            ></span>
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-medium truncate text-slate-900 dark:text-slate-100">
                {proxy.name}
              </span>
              <span class="block text-xs truncate text-slate-500 dark:text-slate-400">
                <span>{getProxyCardLabel(proxy.mode, proxy)}</span>
                {#if getProxyDescription(proxy.mode, proxy)}
                  <span> · </span>
                  <span class="font-mono tabular-nums">
                    {getProxyDescription(proxy.mode, proxy)}
                  </span>
                {/if}
              </span>
            </span>
            {#if proxy.isActive}
              <span class="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true">
                <Check size={15} />
              </span>
            {/if}
          </button>
        {/each}

        <!-- "No proxy (direct)" is the off state — pinned to the bottom of the scroll area. -->
        <div
          class="sticky bottom-0 -mx-3 mt-1 flex flex-col border-t border-slate-200 bg-white px-3 pt-2 pb-3 dark:border-slate-800 dark:bg-slate-900"
        >
          <!-- biome-ignore lint/a11y/useSemanticElements: WAI-ARIA radiogroup option rendered as custom button -->
          <button
            type="button"
            role="radio"
            aria-checked={!activeProxy}
            tabindex={!activeProxy ? 0 : -1}
            data-testid="popup-direct-row"
            onclick={goDirect}
            onkeydown={onRadioKeydown}
            class={cn(
              'relative flex items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
              !activeProxy
                ? 'border-blue-300 dark:border-blue-700 bg-blue-50/70 dark:bg-blue-950/40'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-700'
            )}
          >
            <span class="w-2.5 h-2.5 rounded-full shrink-0 bg-slate-300 dark:bg-slate-600"></span>
            <span class="min-w-0 flex-1">
              <span class="block text-xs font-semibold truncate text-slate-800 dark:text-slate-100">
                {I18nService.getMessage('noProxyDirect')}
              </span>
              <span class="block text-xs truncate text-slate-500 dark:text-slate-400">
                {I18nService.getMessage('noProxyDirectHint')}
              </span>
            </span>
            {#if !activeProxy}
              <span class="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true">
                <Check size={15} />
              </span>
            {/if}
          </button>
        </div>
      </div>
    {:else}
      <EmptyState
        title={I18nService.getMessage('noProxiesYet') || 'No proxy configurations yet'}
        description={I18nService.getMessage('noProxiesDescription') ||
          'Get started by creating your first proxy configuration to control how your browser connects to the internet.'}
        actionLabel={I18nService.getMessage('getStarted') || 'Get Started'}
        onAction={quickAddProxy}
        icon={Cable}
        iconSize={48}
        compact
      />
    {/if}
  </main>
</div>

<style lang="postcss">
/* Popup scrollbar sizing/clamp. Theme-dependent colors live in app.css
   (`.popup-scroll`) so they follow the in-app `.dark` class rather than the
   OS prefers-color-scheme, and to avoid Lightning CSS :global() warnings. */
main {
  max-height: calc(400px - 4rem);
}
</style>
