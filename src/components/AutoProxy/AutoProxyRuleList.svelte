<script lang="ts">
import {
  AlertTriangle,
  ArrowRight,
  GripVertical,
  Pencil,
  Plus,
  Route,
  Server,
  Trash,
  Zap,
} from 'lucide-svelte'
import type { AutoProxyRule, ProxyConfig } from '@/interfaces/settings'
import { I18nService } from '@/services/i18n/i18nService'
import {
  emptyStateCardVariants,
  gradientIconBadgeVariants,
  matchTypeBadgeGradients,
  matchTypeBadgeVariants,
  proxyTypeIconVariants,
  ruleListItemVariants,
  warningBadgeVariants,
} from '@/utils/classPatterns/autoProxy'
import { isOrphanedRule } from '@/utils/proxyModeHelpers'
import Button from '../Button.svelte'
import ConfirmDialog from '../ConfirmDialog.svelte'
import Text from '../Text.svelte'
import ToggleSwitch from '../ToggleSwitch.svelte'

interface Props {
  rules: AutoProxyRule[]
  availableProxies: ProxyConfig[]
  onAddRule: () => void
  onEditRule: (rule: AutoProxyRule) => void
  onDeleteRule: (ruleId: string) => void
  onToggleRule: (ruleId: string, enabled: boolean) => void
  onReorderRules: (rules: AutoProxyRule[]) => void
}

let {
  rules,
  availableProxies,
  onAddRule,
  onEditRule,
  onDeleteRule,
  onToggleRule,
  onReorderRules,
}: Props = $props()

let showDeleteDialog = $state(false)
let deleteConfirmRule = $state<AutoProxyRule | null>(null)
let draggedIndex = $state<number | null>(null)

// Styling variants
const sectionIconBadge = gradientIconBadgeVariants({ color: 'blue' })
const emptyState = emptyStateCardVariants({ color: 'blue' })
const matchTypeBadge = matchTypeBadgeVariants()

function getProxyName(rule: AutoProxyRule): string {
  if (rule.proxyType === 'direct') {
    return I18nService.getMessage('directConnection')
  }
  if (rule.proxyType === 'inline' && rule.inlineProxy) {
    return `${rule.inlineProxy.host}:${rule.inlineProxy.port}`
  }
  if (rule.proxyType === 'existing' && rule.proxyId) {
    const proxy = availableProxies.find((p) => p.id === rule.proxyId)
    return proxy?.name || I18nService.getMessage('unknownProxy')
  }
  return I18nService.getMessage('directConnection')
}

function getProxyColor(rule: AutoProxyRule): string {
  if (rule.proxyType === 'direct') return '#10b981' // green
  if (rule.proxyType === 'existing' && rule.proxyId) {
    const proxy = availableProxies.find((p) => p.id === rule.proxyId)
    return proxy?.color || '#6366f1'
  }
  return '#6366f1' // indigo for inline
}

function checkIsOrphaned(rule: AutoProxyRule): boolean {
  return isOrphanedRule(rule, availableProxies)
}

function getMatchTypeLabel(matchType: AutoProxyRule['matchType']): string {
  const labels = {
    wildcard: I18nService.getMessage('matchTypeWildcard'),
    exact: I18nService.getMessage('matchTypeExact'),
    regex: I18nService.getMessage('matchTypeRegex'),
    cidr: I18nService.getMessage('matchTypeCidr'),
  }
  return labels[matchType] || matchType
}

function handleDragStart(index: number) {
  draggedIndex = index
}

function handleDragOver(event: DragEvent, index: number) {
  event.preventDefault()
  if (draggedIndex === null || draggedIndex === index) return

  // Reorder the rules
  const newRules = [...rules]
  const [draggedRule] = newRules.splice(draggedIndex, 1)
  newRules.splice(index, 0, draggedRule)

  // Update priorities
  const reorderedRules = newRules.map((r, i) => ({ ...r, priority: i }))
  onReorderRules(reorderedRules)
  draggedIndex = index
}

function handleDragEnd() {
  draggedIndex = null
}

function confirmDelete(rule: AutoProxyRule) {
  deleteConfirmRule = rule
  showDeleteDialog = true
}

function handleConfirmDelete() {
  if (deleteConfirmRule) {
    onDeleteRule(deleteConfirmRule.id)
    showDeleteDialog = false
    deleteConfirmRule = null
  }
}

function handleCancelDelete() {
  showDeleteDialog = false
  deleteConfirmRule = null
}
</script>

<div class="space-y-4">
  <!-- Section Header -->
  <div class="flex items-center justify-between">
    <div class="flex items-center gap-2.5">
      <div class={sectionIconBadge.wrapper()}>
        <div class={sectionIconBadge.badge()}>
          <Route size={15} />
        </div>
      </div>
      <div>
        <Text weight="semibold" size="sm" classes="text-slate-900 dark:text-slate-100">
          {I18nService.getMessage('routingRules') || 'Routing Rules'}
        </Text>
        <Text size="xs" color="muted" classes="tabular-nums">
          {I18nService.getMessage('rulesConfigured', [
            String(rules.length),
            rules.length === 1
              ? I18nService.getMessage('ruleSingular')
              : I18nService.getMessage('rulePlural'),
          ])}
        </Text>
      </div>
    </div>
    <Button onclick={onAddRule} color="secondary" size="sm" data-testid="add-rule-btn">
      {#snippet icon()}
        <Plus size={14} />
      {/snippet}
      {I18nService.getMessage('addRule')}
    </Button>
  </div>

  <!-- Rules List -->
  {#if rules.length > 0}
    <div class="space-y-2.5" role="list">
      {#each rules.toSorted((a, b) => a.priority - b.priority) as rule, index (rule.id)}
        {@const isOrphaned = checkIsOrphaned(rule)}
        {@const proxyColor = getProxyColor(rule)}
        {@const isDragging = draggedIndex === index}
        {@const ruleItem = ruleListItemVariants({
          enabled: rule.enabled,
          dragging: isDragging,
          orphaned: isOrphaned,
        })}
        <div
          role="listitem"
          draggable="true"
          ondragstart={() => handleDragStart(index)}
          ondragover={(e) => handleDragOver(e, index)}
          ondragend={handleDragEnd}
          class={ruleItem.wrapper()}
        >
          <!-- Left accent bar -->
          <div
            class={ruleItem.accentBar()}
            class:opacity-100={rule.enabled}
            class:opacity-40={!rule.enabled}
            style="background-color: {proxyColor}"
          ></div>

          <!-- Content -->
          <div class={ruleItem.content()}>
            <div class="flex items-center gap-3">
              <!-- Drag Handle -->
              <div class={ruleItem.dragHandle()} title={I18nService.getMessage('dragToReorder')}>
                <GripVertical size={16} />
              </div>

              <!-- Priority number -->
              <div class={ruleItem.priorityBadge()}>
                <span class="text-xs font-medium font-mono text-slate-500 dark:text-slate-400"
                  >{index + 1}</span
                >
              </div>

              <!-- Pattern and Info -->
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <!-- Pattern code block -->
                  <code class={ruleItem.patternCode()}>{rule.pattern}</code>

                  <!-- Match type badge -->
                  <span
                    class="{matchTypeBadge} {matchTypeBadgeGradients[rule.matchType] ||
                      'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}"
                  >
                    {getMatchTypeLabel(rule.matchType)}
                  </span>

                  <!-- Arrow indicator -->
                  <ArrowRight size={13} class="text-slate-400 shrink-0" />

                  <!-- Proxy destination -->
                  <div class="flex items-center gap-1.5">
                    {#if rule.proxyType === 'direct'}
                      <div class={proxyTypeIconVariants({ type: 'direct' })}>
                        <Zap size={12} class="text-emerald-600 dark:text-emerald-400" />
                      </div>
                    {:else if rule.proxyType === 'inline'}
                      <div class={proxyTypeIconVariants({ type: 'inline' })}>
                        <Server size={12} class="text-blue-600 dark:text-blue-400" />
                      </div>
                    {:else}
                      <div
                        class="w-2.5 h-2.5 rounded-full"
                        style="background-color: {proxyColor}"
                      ></div>
                    {/if}
                    <span class="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {getProxyName(rule)}
                    </span>
                  </div>
                </div>

                <!-- Description and warnings -->
                {#if rule.description || isOrphaned}
                  <div class="flex items-center gap-2 mt-1.5">
                    {#if isOrphaned}
                      <span class={warningBadgeVariants({ color: 'amber' })}>
                        <AlertTriangle size={12} />
                        {I18nService.getMessage('referencedProxyDeleted')}
                      </span>
                    {/if}
                    {#if rule.description}
                      <Text size="xs" color="muted">{rule.description}</Text>
                    {/if}
                  </div>
                {/if}
              </div>

              <!-- Actions -->
              <div class={ruleItem.actions()}>
                <div class="mr-1">
                  <ToggleSwitch
                    checked={rule.enabled}
                    onchange={(checked) => onToggleRule(rule.id, checked)}
                    aria-label={I18nService.getMessage(rule.enabled ? 'disableRule' : 'enableRule')}
                  />
                </div>

                <Button
                  onclick={() => onEditRule(rule)}
                  color="ghost"
                  variant="minimal"
                  size="sm"
                  aria-label={I18nService.getMessage('editRule')}
                  classes="w-8 h-8 p-0 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                  data-testid="edit-rule-btn-{rule.id}"
                >
                  {#snippet icon()}
                    <Pencil size={14} />
                  {/snippet}
                </Button>

                <Button
                  onclick={() => confirmDelete(rule)}
                  color="error"
                  variant="minimal"
                  size="sm"
                  aria-label={I18nService.getMessage('deleteRule')}
                  classes="w-8 h-8 p-0 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                  data-testid="delete-rule-btn-{rule.id}"
                >
                  {#snippet icon()}
                    <Trash size={14} />
                  {/snippet}
                </Button>
              </div>
            </div>
          </div>
        </div>
      {/each}
    </div>
  {:else}
    <!-- Empty State -->
    <div class={emptyState.wrapper()}>
      <div class={emptyState.content()}>
        <div class={emptyState.iconWrapper()}>
          <Route size={24} />
        </div>
        <h3 class={emptyState.title()}>
          {I18nService.getMessage('noRulesYet') || 'No rules defined yet'}
        </h3>
        <p class={emptyState.description()}>
          {I18nService.getMessage('noRulesDescription') ||
            'Add rules to define how URLs should be routed to different proxies'}
        </p>
        <Button onclick={onAddRule} color="primary" size="sm" data-testid="add-rule-empty-btn">
          {#snippet icon()}
            <Plus size={15} />
          {/snippet}
          {I18nService.getMessage('addRule') || 'Add Rule'}
        </Button>
      </div>
    </div>
  {/if}
</div>

<!-- Delete Confirmation Dialog -->
<ConfirmDialog
  bind:open={showDeleteDialog}
  title={I18nService.getMessage('deleteRuleTitle') || 'Delete Rule'}
  message={I18nService.getMessage('deleteRuleMessage', deleteConfirmRule?.pattern || '') ||
    `Are you sure you want to delete the rule "${deleteConfirmRule?.pattern}"?`}
  confirmLabel={I18nService.getMessage('delete')}
  cancelLabel={I18nService.getMessage('cancel')}
  variant="danger"
  onConfirm={handleConfirmDelete}
  onCancel={handleCancelDelete}
/>
