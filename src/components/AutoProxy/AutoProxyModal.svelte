<script lang="ts">
import { GitBranch, Power, Save } from 'lucide-svelte'
import { tick } from 'svelte'
import type {
  AutoProxyConfig,
  AutoProxyRouteType,
  AutoProxyRule,
  AutoProxySubscription,
  ProxyConfig,
  ProxyServer,
} from '@/interfaces/settings'
import { I18nService } from '@/services/i18n/i18nService'
import { getRandomProxyColor } from '@/utils/colors'
import { AlertCircle } from '@/utils/icons'
import Button from '../Button.svelte'
import Modal from '../Modal.svelte'
import BasicSettings from '../ProxyConfig/BasicSettings.svelte'
import SegmentedControl from '../SegmentedControl.svelte'
import Text from '../Text.svelte'
import AutoProxyRuleEditor from './AutoProxyRuleEditor.svelte'
import AutoProxyRuleList from './AutoProxyRuleList.svelte'
import FallbackConfig from './FallbackConfig.svelte'
import PatternTester from './PatternTester.svelte'
import SubscriptionList from './SubscriptionList.svelte'

interface Props {
  proxyConfig?: ProxyConfig
  availableProxies: ProxyConfig[]
  onSave: (config: Omit<ProxyConfig, 'id'>, activate?: boolean) => Promise<void>
  onCancel: () => void
}

let { proxyConfig = undefined, availableProxies, onSave, onCancel }: Props = $props()

// Basic settings state
let name = $state('')
let color = $state('')
let badgeLabel = $state('')
let isActive = $state(false)

// Auto-Proxy config state
let rules = $state<AutoProxyRule[]>([])
let fallbackType = $state<AutoProxyRouteType>('direct')
let fallbackProxyId = $state<string | undefined>(undefined)
let fallbackInlineProxy = $state<ProxyServer | undefined>(undefined)
let subscriptions = $state<AutoProxySubscription[]>([])

// Initialize state from proxyConfig
$effect(() => {
  name = proxyConfig?.name || ''
  color = proxyConfig?.color || getRandomProxyColor()
  badgeLabel = proxyConfig?.badgeLabel || ''
  isActive = proxyConfig?.isActive || false
  rules = proxyConfig?.autoProxy?.rules || []
  subscriptions = proxyConfig?.autoProxy?.subscriptions || []
  fallbackType = proxyConfig?.autoProxy?.fallbackType || 'direct'
  fallbackProxyId = proxyConfig?.autoProxy?.fallbackProxyId
  fallbackInlineProxy = proxyConfig?.autoProxy?.fallbackInlineProxy
})

// UI state
let editingRule = $state<AutoProxyRule | null>(null)
let isAddingRule = $state(false)
let errorMessage = $state('')
let isSubmitting = $state(false)

// Stage the routing editor into tabs (item 15) instead of one dense scroll.
let activeSection = $state<'rules' | 'lists' | 'fallback' | 'test'>('rules')
let sectionTabs = $derived([
  { value: 'rules', label: I18nService.getMessage('apTabRules'), badge: rules.length || undefined },
  {
    value: 'lists',
    label: I18nService.getMessage('subscriptions'),
    badge: subscriptions.length || undefined,
  },
  { value: 'fallback', label: I18nService.getMessage('apTabFallback') },
  { value: 'test', label: I18nService.getMessage('apTabTest') },
])

function handleAddRule() {
  isAddingRule = true
  editingRule = null
}

function handleEditRule(rule: AutoProxyRule) {
  editingRule = rule
  isAddingRule = false
}

function handleSaveRule(ruleData: Omit<AutoProxyRule, 'id' | 'priority'>) {
  const currentEditingRule = editingRule
  if (currentEditingRule) {
    rules = rules.map((r) =>
      r.id === currentEditingRule.id
        ? { ...ruleData, id: currentEditingRule.id, priority: currentEditingRule.priority }
        : r
    )
  } else {
    const newRule: AutoProxyRule = {
      ...ruleData,
      id: crypto.randomUUID(),
      priority: rules.length,
    }
    rules = [...rules, newRule]
  }

  editingRule = null
  isAddingRule = false
}

function handleCancelRuleEdit() {
  editingRule = null
  isAddingRule = false
}

function handleDeleteRule(ruleId: string) {
  rules = rules.filter((r) => r.id !== ruleId)
  rules = rules.map((r, i) => ({ ...r, priority: i }))
}

function handleToggleRule(ruleId: string, enabled: boolean) {
  rules = rules.map((r) => (r.id === ruleId ? { ...r, enabled } : r))
}

function handleReorderRules(newRules: AutoProxyRule[]) {
  rules = newRules
}

function handleSubscriptionsUpdate(newSubscriptions: AutoProxySubscription[]) {
  subscriptions = newSubscriptions
}

function handleFallbackChange(
  newFallbackType: AutoProxyRouteType,
  newFallbackProxyId?: string,
  newFallbackInlineProxy?: ProxyServer
) {
  fallbackType = newFallbackType
  fallbackProxyId = newFallbackProxyId
  fallbackInlineProxy = newFallbackInlineProxy
}

async function handleSubmit(activate = false) {
  errorMessage = ''

  if (!name.trim()) {
    errorMessage = I18nService.getMessage('nameRequired')
    tick().then(() => {
      document
        .querySelector('[data-error-message]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    return
  }

  const enabledSubscriptions = subscriptions.filter((s) => s.enabled && (s.ruleCount || 0) > 0)
  if (rules.length === 0 && enabledSubscriptions.length === 0) {
    errorMessage = I18nService.getMessage('atLeastOneRule')
    tick().then(() => {
      document
        .querySelector('[data-error-message]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    return
  }

  isSubmitting = true

  try {
    const autoProxyConfig: AutoProxyConfig = {
      rules,
      subscriptions: subscriptions.length > 0 ? subscriptions : undefined,
      fallbackType,
      fallbackProxyId,
      fallbackInlineProxy,
    }

    const config: Omit<ProxyConfig, 'id'> = {
      name: name.trim(),
      color,
      badgeLabel: badgeLabel.trim() || undefined,
      isActive,
      quickSwitch: proxyConfig?.quickSwitch,
      mode: 'pac_script',
      autoProxy: autoProxyConfig,
    }

    await onSave(config, activate)
  } catch (error) {
    console.error('Error saving Auto-Proxy config:', error)
    errorMessage = error instanceof Error ? error.message : I18nService.getMessage('failedToSave')
    tick().then(() => {
      document
        .querySelector('[data-error-message]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  } finally {
    isSubmitting = false
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    if (isAddingRule || editingRule) {
      handleCancelRuleEdit()
    } else {
      onCancel()
    }
  }
}

// Filter out the current config from available proxies (can't reference itself)
let selectableProxies = $derived(
  availableProxies.filter((p) => p.id !== proxyConfig?.id && p.autoProxy === undefined)
)
</script>

<Modal
  title={proxyConfig
    ? I18nService.getMessage('editAutoProxy')
    : I18nService.getMessage('createAutoProxy')}
  subtitle={I18nService.getMessage('autoProxySubtitle')}
  titleId="auto-proxy-title"
  size="xl"
  onClose={onCancel}
  onKeydown={handleKeydown}
  closeTestId="auto-proxy-close-btn"
  bodyClass="space-y-5"
>
  {#snippet icon()}
    <GitBranch size={18} />
  {/snippet}

  <!-- Shared Basic Settings Block (identical to ProxyConfigModal) -->
  <div
    class="rounded-xl p-4 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800"
  >
    <BasicSettings
      bind:name
      bind:color
      bind:badgeLabel
      bind:isActive
      nameInputId="name"
      namePlaceholder={I18nService.getMessage('autoProxyNamePlaceholder')}
    />
  </div>

  <!-- Rule Editor (when adding/editing) -->
  {#if isAddingRule || editingRule}
    <div
      class="rounded-xl p-4 bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-4"
    >
      <div
        class="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-800"
      >
        <Text weight="semibold" size="sm">
          {editingRule ? I18nService.getMessage('editRule') : I18nService.getMessage('addRule')}
        </Text>
      </div>
      <AutoProxyRuleEditor
        rule={editingRule || undefined}
        availableProxies={selectableProxies}
        onSave={handleSaveRule}
        onCancel={handleCancelRuleEdit}
      />
    </div>
  {:else}
    <!-- Staged into tabs so the editor isn't one dense scroll (item 15) -->
    <SegmentedControl
      options={sectionTabs}
      value={activeSection}
      onchange={(v) => (activeSection = v as typeof activeSection)}
      size="sm"
      fullWidth
      aria-label={I18nService.getMessage('autoProxyMode')}
    />

    {#if activeSection === 'rules'}
      <AutoProxyRuleList
        {rules}
        availableProxies={selectableProxies}
        onAddRule={handleAddRule}
        onEditRule={handleEditRule}
        onDeleteRule={handleDeleteRule}
        onToggleRule={handleToggleRule}
        onReorderRules={handleReorderRules}
      />
    {:else if activeSection === 'lists'}
      <SubscriptionList
        {subscriptions}
        availableProxies={selectableProxies}
        onUpdate={handleSubscriptionsUpdate}
      />
    {:else if activeSection === 'fallback'}
      <FallbackConfig
        {fallbackType}
        {fallbackProxyId}
        {fallbackInlineProxy}
        availableProxies={selectableProxies}
        onchange={handleFallbackChange}
      />
    {:else if activeSection === 'test'}
      <PatternTester
        {rules}
        {subscriptions}
        {fallbackType}
        {fallbackProxyId}
        {fallbackInlineProxy}
        availableProxies={selectableProxies}
      />
    {/if}
  {/if}

  <!-- Error Message -->
  {#if errorMessage}
    <div
      class="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/70"
      data-error-message
      role="alert"
    >
      <AlertCircle size={16} class="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
      <p class="text-red-700 dark:text-red-300 text-sm font-medium">{errorMessage}</p>
    </div>
  {/if}

  {#snippet footer()}
    <Button color="ghost" onclick={onCancel} data-testid="auto-proxy-cancel-btn">
      {I18nService.getMessage('cancel')}
    </Button>
    <Button
      color="secondary"
      onclick={() => handleSubmit(false)}
      disabled={isSubmitting || isAddingRule || !!editingRule}
      data-testid="auto-proxy-save-btn"
    >
      {#snippet icon()}
        <Save size={15} />
      {/snippet}
      {I18nService.getMessage('save')}
    </Button>
    <Button
      color="primary"
      onclick={() => handleSubmit(true)}
      disabled={isSubmitting || isAddingRule || !!editingRule}
      data-testid="auto-proxy-save-activate-btn"
    >
      {#snippet icon()}
        <Power size={15} />
      {/snippet}
      {I18nService.getMessage('saveAndTurnOn') || 'Save & Turn On'}
    </Button>
  {/snippet}
</Modal>
