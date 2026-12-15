<script lang="ts">
import { ArrowRight, CheckCircle, FlaskConical, Search, XCircle, Zap } from 'lucide-svelte'
import type {
  AutoProxyRouteType,
  AutoProxyRule,
  AutoProxySubscription,
  ProxyConfig,
  ProxyServer,
} from '@/interfaces/settings'
import { I18nService } from '@/services/i18n/i18nService'
import { PACScriptGenerator } from '@/services/PACScriptGenerator'
import {
  formInputVariants,
  gradientIconBadgeVariants,
  gradientSectionVariants,
} from '@/utils/classPatterns/autoProxy'
import Button from '../Button.svelte'
import Text from '../Text.svelte'

interface Props {
  rules: AutoProxyRule[]
  availableProxies: ProxyConfig[]
  subscriptions?: AutoProxySubscription[]
  fallbackType?: AutoProxyRouteType
  fallbackProxyId?: string
  fallbackInlineProxy?: ProxyServer
}

let {
  rules,
  availableProxies,
  subscriptions = [],
  fallbackType = 'direct',
  fallbackProxyId = undefined,
  fallbackInlineProxy = undefined,
}: Props = $props()

let testUrl = $state('')
let testResult = $state<{
  matched: boolean
  rule?: AutoProxyRule
  proxyResult: string
  source?: 'rule' | 'subscription' | 'fallback'
} | null>(null)

// Styles using reusable patterns
const cyanSection = gradientSectionVariants({ color: 'cyan', rounded: '2xl' })
const cyanIconBadge = gradientIconBadgeVariants({ color: 'cyan', size: 'md' })
const greenSection = gradientSectionVariants({ color: 'green' })
const greenIconBadge = gradientIconBadgeVariants({ color: 'green', size: 'md' })
const slateSection = gradientSectionVariants({ color: 'slate' })

function handleTest() {
  if (!testUrl.trim()) {
    testResult = null
    return
  }

  testResult = PACScriptGenerator.testUrl(testUrl, rules, availableProxies, {
    subscriptions,
    fallbackType,
    fallbackProxyId,
    fallbackInlineProxy,
  })
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    handleTest()
  }
}

// Semantic color tokens for proxy type indicators
const PROXY_DOT_COLORS = {
  none: '#64748b', // slate-500 — no rule matched
  direct: '#10b981', // emerald-500 — direct connection
  inline: '#6366f1', // indigo-500 — inline/fallback proxy
} as const

function getProxyColor(rule: AutoProxyRule | undefined): string {
  if (!rule) return PROXY_DOT_COLORS.none
  if (rule.proxyType === 'direct') return PROXY_DOT_COLORS.direct
  if (rule.proxyType === 'existing' && rule.proxyId) {
    const proxy = availableProxies.find((p) => p.id === rule.proxyId)
    return proxy?.color || PROXY_DOT_COLORS.inline
  }
  return PROXY_DOT_COLORS.inline
}
</script>

<div class={cyanSection.wrapper()}>
  <div class="{cyanSection.content()} p-4">
    <!-- Header -->
    <div class="flex items-center gap-2.5 mb-4">
      <div class={cyanIconBadge.wrapper()}>
        <div class={cyanIconBadge.badge()}>
          <FlaskConical size={16} />
        </div>
      </div>
      <div>
        <Text weight="semibold" size="sm" classes="text-slate-900 dark:text-slate-100">
          {I18nService.getMessage('testPattern') || 'Test Pattern'}
        </Text>
        <Text size="xs" color="muted">{I18nService.getMessage('testPatternHint')}</Text>
      </div>
    </div>

    <!-- Input section -->
    <div class="flex gap-2">
      <div class="flex-1 relative">
        <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search size={15} class="text-slate-400" />
        </div>
        <input
          type="text"
          bind:value={testUrl}
          onkeydown={handleKeydown}
          placeholder={I18nService.getMessage('testUrlPlaceholder') ||
            'Enter a URL to test (e.g., https://google.com)'}
          class="{formInputVariants({ state: 'default', variant: 'mono' })} pl-9"
          data-testid="test-url-input"
        >
      </div>

      <Button onclick={handleTest} color="primary" data-testid="test-pattern-btn">
        {#snippet icon()}
          <Zap size={14} />
        {/snippet}
        {I18nService.getMessage('testButton')}
      </Button>
    </div>

    <!-- Result section -->
    {#if testResult}
      <div class="mt-4" role="status" aria-live="polite">
        {#if testResult.matched}
          <!-- Match found -->
          <div class={greenSection.wrapper()}>
            <div class="relative p-3.5 {greenSection.content()}">
              <div class="flex items-start gap-3">
                <div class={greenIconBadge.wrapper()}>
                  <div class="{greenIconBadge.badge()} rounded-full">
                    <CheckCircle size={16} />
                  </div>
                </div>

                <div class="flex-1 min-w-0">
                  <div class="text-sm font-semibold text-emerald-800 dark:text-emerald-300 mb-1">
                    {I18nService.getMessage('patternMatches') || 'Pattern matches!'}
                  </div>

                  <div class="flex items-center gap-2 flex-wrap text-xs">
                    <span class="text-slate-600 dark:text-slate-300"
                      >{I18nService.getMessage('ruleLabel')}</span
                    >
                    <code
                      class="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 rounded font-mono text-xs"
                    >
                      {testResult.source === 'subscription'
                        ? I18nService.getMessage('matchedSubscription')
                        : testResult.rule?.pattern}
                    </code>
                    <ArrowRight size={13} class="text-slate-400" />
                    <div class="flex items-center gap-1.5">
                      <div
                        class="w-2.5 h-2.5 rounded-full"
                        style="background-color: {getProxyColor(testResult.rule)}"
                      ></div>
                      <span class="font-medium text-slate-800 dark:text-slate-200"
                        >{testResult.proxyResult}</span
                      >
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        {:else}
          <!-- No match - fallback -->
          <div class={slateSection.wrapper()}>
            <div class="relative p-3.5 {slateSection.content()}">
              <div class="flex items-start gap-3">
                <div
                  class="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center shrink-0"
                >
                  <XCircle size={16} class="text-slate-600 dark:text-slate-300" />
                </div>

                <div class="flex-1">
                  <span class="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {I18nService.getMessage('noPatternMatch') || 'No pattern matches'}
                  </span>
                  <div class="flex items-center gap-2 flex-wrap text-xs mt-1">
                    <span class="text-slate-500 dark:text-slate-400">
                      {I18nService.getMessage('useFallback') ||
                        'Fallback behavior will be used for this URL'}
                    </span>
                    <ArrowRight size={13} class="text-slate-400" />
                    <span class="font-medium text-slate-700 dark:text-slate-200">
                      {testResult.proxyResult}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        {/if}
      </div>
    {:else}
      <!-- Placeholder hint -->
      <div
        class="mt-4 p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
      >
        <p class="text-xs text-center text-slate-500 dark:text-slate-400">
          {I18nService.getMessage('testPatternHelp')}
        </p>
      </div>
    {/if}
  </div>
</div>
