<script lang="ts">
import ToggleSwitch from '@/components/ToggleSwitch.svelte'
import type { ListViewType, ProxyConfig, ViewMode } from '@/interfaces'
import { I18nService } from '@/services/i18n/i18nService'
import { settingsStore } from '@/stores/settingsStore'
import { toastStore } from '@/stores/toastStore'
import { flexPatterns, scriptItemVariants } from '@/utils/classPatterns'
import { cn } from '@/utils/cn'
import { GripVertical, Lock, Pencil, ShieldCheck, Trash, Zap } from '@/utils/icons'
import {
  getProxyCardLabel,
  getProxyDescription,
  getProxyModeColor,
  getProxyModeIcon,
} from '@/utils/proxyModeHelpers'
import { colors } from '@/utils/theme'
import Button from './Button.svelte'
import ConfirmDialog from './ConfirmDialog.svelte'
import DraggableItem from './DragDrop/DraggableItem.svelte'
import Tooltip from './Tooltip.svelte'

interface Props {
  proxy: ProxyConfig
  pageType?: ListViewType
  dragType?: string
  onScriptEdit: (scriptId: string) => void
  disableDrag?: boolean
  viewMode?: ViewMode
  autoProxyRefMap?: Map<string, { configName: string; ruleCount: number }[]>
}

let {
  proxy,
  pageType = 'POPUP',
  onScriptEdit,
  dragType = $bindable(),
  disableDrag = false,
  viewMode = 'grid',
  autoProxyRefMap,
}: Props = $props()

let modeColors = $derived(getProxyModeColor(proxy.mode, proxy))
let ModeIcon = $derived(getProxyModeIcon(proxy.mode, proxy))
let modeLabel = $derived(getProxyCardLabel(proxy.mode, proxy))
let proxyDesc = $derived(getProxyDescription(proxy.mode, proxy))
let showDeleteDialog = $state(false)
// Use pre-computed map from parent (O(1) lookup) instead of per-item search (O(n))
let autoProxyRefs = $derived(proxy.id && autoProxyRefMap ? autoProxyRefMap.get(proxy.id) || [] : [])

// Check if proxy has authentication configured
let hasAuthentication = $derived(() => {
  // Check manual proxy rules
  if (proxy.rules) {
    const checkProxy = (p: typeof proxy.rules.singleProxy) => p && (p.username || p.password)

    if (checkProxy(proxy.rules.singleProxy)) return true
    if (checkProxy(proxy.rules.proxyForHttp)) return true
    if (checkProxy(proxy.rules.proxyForHttps)) return true
    if (checkProxy(proxy.rules.proxyForFtp)) return true
    if (checkProxy(proxy.rules.fallbackProxy)) return true
  }

  // Check Auto-Proxy inline proxies
  if (proxy.autoProxy) {
    // Check rules with inline proxies
    const hasAuthInRules = proxy.autoProxy.rules.some(
      (rule) => rule.inlineProxy && (rule.inlineProxy.username || rule.inlineProxy.password)
    )
    if (hasAuthInRules) return true

    // Check fallback inline proxy
    if (
      proxy.autoProxy.fallbackInlineProxy &&
      (proxy.autoProxy.fallbackInlineProxy.username || proxy.autoProxy.fallbackInlineProxy.password)
    ) {
      return true
    }
  }

  return false
})

// Generate delete confirmation message with Auto-Proxy warning if applicable
let deleteMessage = $derived(() => {
  const baseMessage = I18nService.getMessage('deleteProxyMessage', proxy.name)
  if (autoProxyRefs.length === 0) {
    return baseMessage
  }

  // Build a clearer warning message
  const warningIntro =
    I18nService.getMessage('autoProxyReferenceWarning') ||
    'This proxy is used by the following Auto-Proxy configurations:'
  const refList = autoProxyRefs
    .map((r) => {
      const refText =
        r.ruleCount === 1
          ? I18nService.getMessage('autoProxyRefSingular') || '1 rule'
          : I18nService.getMessage('autoProxyRefPlural', String(r.ruleCount)) ||
            `${r.ruleCount} rules`
      return `  • ${r.configName} (${refText})`
    })
    .join('\n')
  const consequence =
    I18nService.getMessage('autoProxyDeleteConsequence') ||
    'These rules will be automatically removed when you delete this proxy.'

  return `${baseMessage}\n\n${warningIntro}\n${refList}\n\n${consequence}`
})

async function handleSetProxy(isActive: boolean, scriptId?: string) {
  if (!scriptId) return
  await settingsStore.setProxy(scriptId, isActive)
  const message = isActive
    ? I18nService.getMessage('proxyEnabled', proxy.name)
    : I18nService.getMessage('proxyDisabled', proxy.name)
  toastStore.show(message, isActive ? 'success' : 'info')
}

function openEditor(scriptId?: string) {
  if (!scriptId) return
  onScriptEdit(scriptId)
}

// Keyboard/click accessible alternative to drag-and-drop for managing the
// Quick Switch rotation.
async function toggleQuickSwitch() {
  if (!proxy.id) return
  const next = !proxy.quickSwitch
  await settingsStore.updateScriptQuickSwitch(proxy.id, next)
  toastStore.show(
    next
      ? I18nService.getMessage('addedToQuickSwitch', proxy.name)
      : I18nService.getMessage('removedFromQuickSwitch', proxy.name),
    'success'
  )
}

function confirmDelete() {
  showDeleteDialog = true
}

async function handleScriptDelete() {
  if (!proxy.id) return
  await settingsStore.deletePACScript(proxy.id)
  const message = I18nService.getMessage('proxyDeleted', proxy.name)
  toastStore.show(message, 'success')
}
</script>

<DraggableItem
  name={proxy.name || ''}
  id={proxy.id || ''}
  dataType={pageType}
  disabled={pageType === 'POPUP' || disableDrag}
  bind:dragType
>
  <!-- biome-ignore lint/a11y/useSemanticElements: proxy card contains nested toggle/edit/delete buttons; native button nesting is invalid HTML -->
  <div
    class={cn(
      scriptItemVariants({
        viewMode,
        pageType,
        isActive: proxy.isActive,
      }),
      // List view: horizontal layout with content on left and actions on right
      pageType === 'OPTIONS' && viewMode === 'list' && 'flex items-center gap-4 py-3',
      pageType === 'OPTIONS' && viewMode === 'grid' && 'flex flex-col justify-between gap-3.5'
    )}
    style={`border-left-color: ${proxy.color}`}
    role="button"
    tabindex="0"
    data-testid={`proxy-item-${proxy.name}`}
    onkeydown={pageType === 'OPTIONS'
      ? (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            handleSetProxy(!proxy.isActive, proxy.id)
          }
        }
      : undefined}
  >
    <!-- Main Content Wrapper (left side in list view) -->
    <div
      class={cn(
        'flex-1 min-w-0',
        viewMode === 'list' ? 'flex flex-col gap-1' : 'space-y-2.5'
      )}
    >
      <!-- Card Header -->
      <div class={cn(flexPatterns.between, 'gap-2 min-w-0')}>
        <div class={cn(flexPatterns.centerVertical, 'gap-2 min-w-0 flex-1')}>
          {#if pageType !== 'POPUP' && !disableDrag}
            <!-- Drag handle (only for OPTIONS and QUICK_SWITCH when drag is enabled) -->
            <div
              class={cn(
                'hidden group-hover:flex cursor-grab active:cursor-grabbing shrink-0',
                colors.icon.muted,
                'hover:text-slate-600 dark:hover:text-slate-300'
              )}
              aria-hidden="true"
              title={I18nService.getMessage('dragToQuickSwitch')}
            >
              <GripVertical size={15} />
            </div>
          {/if}

          <!-- Color indicator dot -->
          <span
            class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/10 dark:ring-white/10"
            style={`background-color: ${proxy.color}`}
            role="img"
            aria-label="Proxy color: {proxy.color}"
          ></span>

          <!-- Mode icon inline (POPUP only) -->
          {#if pageType === 'POPUP'}
            <ModeIcon size={14} class={cn('shrink-0', modeColors.text)} />
          {/if}

          <h3 class={cn('text-sm font-semibold truncate', colors.text.default)}>
            {proxy.name}
          </h3>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          {#if hasAuthentication()}
            <span
              class="inline-flex items-center justify-center w-6 h-6 rounded-md border bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/60"
              role="status"
              aria-label="This proxy uses authentication"
              title={I18nService.getMessage('proxyHasAuth') || 'Authentication configured'}
            >
              <Lock size={12} aria-hidden="true" />
            </span>
          {/if}

          {#if proxy.isActive && pageType !== 'POPUP'}
            <span
              class={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium border',
                colors.success.light,
                colors.success.text,
                colors.success.border
              )}
              role="status"
              aria-label="This proxy is currently active"
            >
              <ShieldCheck size={12} aria-hidden="true" />
              Active
            </span>
          {/if}

          {#if pageType === 'POPUP' || pageType === 'QUICK_SWITCH'}
            <ToggleSwitch
              checked={proxy.isActive}
              onchange={(checked) => handleSetProxy(checked, proxy.id)}
              aria-label={I18nService.getMessage(
                proxy.isActive ? 'toggleProxyOff' : 'toggleProxyOn',
                proxy.name
              )}
            />
          {/if}
        </div>
      </div>

      <!-- Card Content -->
      {#if pageType !== 'POPUP'}
        {#if viewMode === 'list'}
          <div class="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
            <span
              class="inline-flex items-center gap-1 shrink-0 text-slate-600 dark:text-slate-300"
            >
              <ModeIcon size={12} />
              <span>{modeLabel}</span>
            </span>
            {#if proxyDesc}
              <span aria-hidden="true">·</span>
              <p class="font-mono tabular-nums truncate">{proxyDesc}</p>
            {/if}
          </div>
        {:else}
          <div class="space-y-1.5 min-w-0">
            <span
              class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80"
            >
              <ModeIcon size={12} class="text-slate-500 dark:text-slate-400" />
              <span>{modeLabel}</span>
            </span>

            {#if proxyDesc}
              <p
                class="text-xs font-mono tabular-nums truncate text-slate-500 dark:text-slate-400"
                title={proxyDesc}
              >
                {proxyDesc}
              </p>
            {/if}
          </div>
        {/if}
      {/if}
    </div>
    <!-- End Main Content Wrapper -->

    <!-- Actions Section -->
    {#if pageType === 'OPTIONS'}
      {#if viewMode === 'list'}
        <!-- List View: Actions on right side -->
        <div class={cn(flexPatterns.centerVertical, 'gap-1.5 shrink-0')}>
          <div class="mr-1.5">
            <ToggleSwitch
              checked={proxy.isActive}
              onchange={(checked) => handleSetProxy(checked, proxy.id)}
              aria-label={I18nService.getMessage(
                proxy.isActive ? 'toggleProxyOff' : 'toggleProxyOn',
                proxy.name
              )}
            />
          </div>

          <Tooltip
            text={proxy.quickSwitch ? 'Remove from Quick Switch' : 'Pin to Quick Switch'}
            position="top"
          >
            <Button
              color={proxy.quickSwitch ? 'primary' : 'ghost'}
              minimal
              size="sm"
              onclick={toggleQuickSwitch}
              aria-label={I18nService.getMessage(
                proxy.quickSwitch ? 'removeFromQuickSwitch' : 'addToQuickSwitch',
                proxy.name
              )}
              classes={cn(
                'w-8 h-8 p-0',
                proxy.quickSwitch && 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
              )}
              data-testid={`quick-switch-toggle-${proxy.id}`}
            >
              {#snippet icon()}
                <Zap size={15} />
              {/snippet}
            </Button>
          </Tooltip>

          <Tooltip text={I18nService.getMessage('edit') || 'Edit'} position="top">
            <Button
              color="ghost"
              minimal
              size="sm"
              onclick={() => openEditor(proxy.id)}
              aria-label={I18nService.getMessage('editConfiguration', proxy.name)}
              classes="w-8 h-8 p-0"
            >
              {#snippet icon()}
                <Pencil size={15} />
              {/snippet}
            </Button>
          </Tooltip>

          <Tooltip text={I18nService.getMessage('delete') || 'Delete'} position="top">
            <Button
              color="error"
              minimal
              size="sm"
              onclick={confirmDelete}
              aria-label={I18nService.getMessage('deleteConfiguration', proxy.name)}
              classes="w-8 h-8 p-0 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400"
              data-testid={`delete-proxy-button-${proxy.id}`}
            >
              {#snippet icon()}
                <Trash size={15} />
              {/snippet}
            </Button>
          </Tooltip>
        </div>
      {:else}
        <!-- Grid View: Compact non-clipping footer -->
        <div
          class={cn(
            flexPatterns.between,
            'pt-3 border-t',
            colors.border.default
          )}
        >
          <ToggleSwitch
            checked={proxy.isActive}
            onchange={(checked) => handleSetProxy(checked, proxy.id)}
            aria-label={I18nService.getMessage(
              proxy.isActive ? 'toggleProxyOff' : 'toggleProxyOn',
              proxy.name
            )}
          />

          <div class={cn(flexPatterns.centerVertical, 'gap-1')}>
            <Tooltip
              text={proxy.quickSwitch ? 'Remove from Quick Switch' : 'Pin to Quick Switch'}
              position="top"
            >
              <Button
                color={proxy.quickSwitch ? 'primary' : 'ghost'}
                minimal
                size="sm"
                onclick={toggleQuickSwitch}
                aria-label={I18nService.getMessage(
                  proxy.quickSwitch ? 'removeFromQuickSwitch' : 'addToQuickSwitch',
                  proxy.name
                )}
                classes={cn(
                  'w-8 h-8 p-0',
                  proxy.quickSwitch &&
                    'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                )}
                data-testid={`quick-switch-toggle-${proxy.id}`}
              >
                {#snippet icon()}
                  <Zap size={15} />
                {/snippet}
              </Button>
            </Tooltip>

            <Tooltip text={I18nService.getMessage('edit') || 'Edit'} position="top">
              <Button
                color="ghost"
                minimal
                size="sm"
                onclick={() => openEditor(proxy.id)}
                aria-label={I18nService.getMessage('editConfiguration', proxy.name)}
                classes="w-8 h-8 p-0"
              >
                {#snippet icon()}
                  <Pencil size={15} />
                {/snippet}
              </Button>
            </Tooltip>

            <Tooltip text={I18nService.getMessage('delete') || 'Delete'} position="top">
              <Button
                color="error"
                minimal
                size="sm"
                onclick={confirmDelete}
                aria-label={I18nService.getMessage('deleteConfiguration', proxy.name)}
                classes="w-8 h-8 p-0 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                data-testid={`delete-proxy-button-${proxy.id}`}
              >
                {#snippet icon()}
                  <Trash size={15} />
                {/snippet}
              </Button>
            </Tooltip>
          </div>
        </div>
      {/if}
    {/if}
  </div>
</DraggableItem>

<ConfirmDialog
  bind:open={showDeleteDialog}
  title={I18nService.getMessage('deleteProxyTitle')}
  message={deleteMessage()}
  confirmLabel={I18nService.getMessage('delete')}
  cancelLabel={I18nService.getMessage('cancel')}
  variant="danger"
  onConfirm={handleScriptDelete}
  onCancel={() => {}}
/>
