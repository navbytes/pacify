<script lang="ts">
import { I18nService } from '@/services/i18n/i18nService'
import { flexPatterns, modalVariants } from '@/utils/classPatterns'
import { cn } from '@/utils/cn'
import {
  Cable,
  Check,
  Download,
  Globe,
  Keyboard,
  Route,
  Settings,
  Shield,
  Zap,
} from '@/utils/icons'
import { modalFocus } from '@/utils/modalFocus'
import { colors } from '@/utils/theme'
import Button from '../Button.svelte'
import Text from '../Text.svelte'

interface Props {
  open?: boolean
  onComplete: () => void
  onCreateProxy: () => void
  onImport?: () => void
}

let { open = $bindable(false), onComplete, onCreateProxy, onImport }: Props = $props()

let currentStep = $state(0)

const steps = [
  {
    id: 'welcome',
    titleKey: 'onboardingWelcomeTitle',
    titleFallback: 'Welcome to PACify',
    descriptionKey: 'onboardingWelcomeDescription',
    descriptionFallback:
      'The modern proxy manager for Chrome. Configure, switch, and manage your proxy settings with ease.',
    icon: Globe,
    features: null,
  },
  {
    id: 'features',
    titleKey: 'onboardingFeaturesTitle',
    titleFallback: 'Powerful Features',
    descriptionKey: 'onboardingFeaturesDescription',
    descriptionFallback: 'Everything you need to manage your proxies effectively.',
    icon: Zap,
    features: [
      {
        icon: Cable,
        titleKey: 'onboardingFeatureProxies',
        titleFallback: 'Multiple Proxy Profiles',
        descKey: 'onboardingFeatureProxiesDesc',
        descFallback: 'Create and switch between different proxy configurations instantly.',
      },
      {
        icon: Route,
        titleKey: 'onboardingFeatureAutoProxy',
        titleFallback: 'Auto-Proxy Rules',
        descKey: 'onboardingFeatureAutoProxyDesc',
        descFallback: 'Route traffic based on URL patterns with smart routing rules.',
      },
      {
        icon: Shield,
        titleKey: 'onboardingFeaturePAC',
        titleFallback: 'PAC Script Support',
        descKey: 'onboardingFeaturePACDesc',
        descFallback: 'Use custom PAC scripts for advanced proxy configuration.',
      },
    ],
  },
  {
    id: 'shortcuts',
    titleKey: 'onboardingShortcutsTitle',
    titleFallback: 'Keyboard Shortcuts',
    descriptionKey: 'onboardingShortcutsDescription',
    descriptionFallback: 'Work faster with keyboard shortcuts.',
    icon: Keyboard,
    features: [
      {
        icon: null,
        shortcut: 'Ctrl+N',
        titleKey: 'onboardingShortcutNewProxy',
        titleFallback: 'Create new proxy',
        descKey: null,
        descFallback: null,
      },
      {
        icon: null,
        shortcut: 'Ctrl+K',
        titleKey: 'onboardingShortcutSearch',
        titleFallback: 'Search proxies',
        descKey: null,
        descFallback: null,
      },
      {
        icon: null,
        shortcut: 'Esc',
        titleKey: 'onboardingShortcutClose',
        titleFallback: 'Close modal',
        descKey: null,
        descFallback: null,
      },
    ],
  },
  {
    id: 'migrate',
    titleKey: 'onboardingMigrateTitle',
    titleFallback: 'Coming from another proxy manager?',
    descriptionKey: 'onboardingMigrateDescription',
    descriptionFallback:
      'Import your setup from SwitchyOmega, FoxyProxy, a PAC file, or a PACify backup — in one step.',
    icon: Download,
    features: null,
  },
  {
    id: 'getStarted',
    titleKey: 'onboardingGetStartedTitle',
    titleFallback: "You're All Set!",
    descriptionKey: 'onboardingGetStartedDescription',
    descriptionFallback:
      'Create your first proxy configuration to get started, or explore the settings.',
    icon: Check,
    features: null,
  },
]

function getMessage(key: string, fallback: string): string {
  return I18nService.getMessage(key) || fallback
}

function nextStep() {
  if (currentStep < steps.length - 1) {
    currentStep++
  }
}

function prevStep() {
  if (currentStep > 0) {
    currentStep--
  }
}

function handleComplete() {
  open = false
  onComplete()
}

function handleCreateProxy() {
  open = false
  onComplete()
  onCreateProxy()
}

function handleImport() {
  open = false
  onComplete()
  onImport?.()
}

function handleBackdropClick(e: MouseEvent) {
  if (e.target === e.currentTarget) {
    handleComplete()
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    handleComplete()
  } else if (e.key === 'ArrowRight' && currentStep < steps.length - 1) {
    nextStep()
  } else if (e.key === 'ArrowLeft' && currentStep > 0) {
    prevStep()
  }
}

const step = $derived(steps[currentStep])
const StepIcon = $derived(step.icon)
const isLastStep = $derived(currentStep === steps.length - 1)
const isFirstStep = $derived(currentStep === 0)
</script>

{#if open}
  <div
    class={cn(modalVariants.overlay(), flexPatterns.center)}
    onclick={handleBackdropClick}
    onkeydown={handleKeydown}
    role="dialog"
    aria-modal="true"
    aria-labelledby="onboarding-title"
    tabindex="-1"
  >
    <div
      use:modalFocus
      tabindex="-1"
      class={cn(modalVariants.content({ size: 'md' }), 'mx-4 animate-scale-in overflow-hidden')}
    >
      <!-- Content -->
      <div class="p-7">
        <!-- Icon -->
        <div class={cn(flexPatterns.center, 'mb-5')}>
          <div
            class="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-100 dark:border-blue-900/50 flex items-center justify-center"
          >
            <StepIcon size={28} class="text-blue-600 dark:text-blue-400" strokeWidth={1.75} />
          </div>
        </div>

        <!-- Title & Description -->
        <div class="text-center mb-6">
          <h2
            id="onboarding-title"
            class="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-2"
          >
            {getMessage(step.titleKey, step.titleFallback)}
          </h2>
          <Text as="p" color="muted" size="sm">
            {getMessage(step.descriptionKey, step.descriptionFallback)}
          </Text>
        </div>

        <!-- Features list (if applicable) -->
        {#if step.features}
          <div class="space-y-2.5 mb-6">
            {#each step.features as feature}
              <div
                class="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800"
              >
                {#if feature.icon}
                  {@const FeatureIcon = feature.icon}
                  <div
                    class="shrink-0 w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center"
                  >
                    <FeatureIcon size={16} />
                  </div>
                {:else if feature.shortcut}
                  <kbd
                    class={cn(
                      'shrink-0 px-2 py-1 rounded-md font-mono text-xs font-semibold',
                      'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700',
                      colors.text.default
                    )}
                  >
                    {feature.shortcut}
                  </kbd>
                {/if}
                <div>
                  <Text as="p" size="sm" weight="semibold" classes="mb-0.5">
                    {getMessage(feature.titleKey, feature.titleFallback)}
                  </Text>
                  {#if feature.descKey}
                    <Text as="p" color="muted" size="xs">
                      {getMessage(feature.descKey, feature.descFallback ?? '')}
                    </Text>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {/if}

        <!-- Migration step CTA -->
        {#if step.id === 'migrate' && onImport}
          <div class={cn(flexPatterns.center, 'mb-6')}>
            <Button color="primary" onclick={handleImport} data-testid="onboarding-migrate-btn">
              {#snippet icon()}
                <Download size={16} />
              {/snippet}
              {getMessage('onboardingImportSetup', 'Import my setup')}
            </Button>
          </div>
        {/if}

        <!-- Get Started actions (last step) -->
        {#if isLastStep}
          <div class={cn(flexPatterns.center, 'gap-3 mb-3')}>
            <Button color="primary" onclick={handleCreateProxy}>
              {#snippet icon()}
                <Cable size={16} />
              {/snippet}
              {getMessage('onboardingCreateFirstProxy', 'Create First Proxy')}
            </Button>
            <Button color="secondary" onclick={handleComplete}>
              {#snippet icon()}
                <Settings size={16} />
              {/snippet}
              {getMessage('onboardingExploreSettings', 'Explore Settings')}
            </Button>
          </div>
          {#if onImport}
            <div class={cn(flexPatterns.center, 'mb-6')}>
              <Button
                color="ghost"
                size="sm"
                onclick={handleImport}
                data-testid="onboarding-import-btn"
              >
                {#snippet icon()}
                  <Download size={14} />
                {/snippet}
                {getMessage(
                  'onboardingImport',
                  'Coming from another proxy manager? Import your setup'
                )}
              </Button>
            </div>
          {/if}
        {/if}

        <!-- Step dots -->
        <div class={cn(flexPatterns.center, 'gap-2 mb-6')}>
          {#each steps as _, index}
            <button
              type="button"
              class={cn(
                'h-2 rounded-full transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
                index === currentStep
                  ? 'bg-blue-600 dark:bg-blue-500 w-6'
                  : 'bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-600 w-2'
              )}
              onclick={() => (currentStep = index)}
              aria-label={`Go to step ${index + 1}`}
            ></button>
          {/each}
        </div>

        <!-- Navigation -->
        <div class={cn(flexPatterns.between)}>
          <Button
            color="ghost"
            onclick={prevStep}
            disabled={isFirstStep}
            classes={isFirstStep ? 'invisible' : ''}
          >
            {getMessage('previous', 'Previous')}
          </Button>

          {#if !isLastStep}
            <div class={cn(flexPatterns.center, 'gap-2')}>
              <Button color="ghost" onclick={handleComplete}>
                {getMessage('skipTour', 'Skip tour')}
              </Button>
              <Button color="primary" onclick={nextStep}>{getMessage('next', 'Next')}</Button>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>
{/if}
