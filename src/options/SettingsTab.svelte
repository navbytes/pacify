<script lang="ts">
import BackupRestore from '@/components/BackupRestore.svelte'
import SectionHeader from '@/components/ProxyConfigs/SectionHeader.svelte'
import Text from '@/components/Text.svelte'
import ToggleSwitch from '@/components/ToggleSwitch.svelte'
import Tooltip from '@/components/Tooltip.svelte'
import { I18nService } from '@/services/i18n/i18nService'
import { StorageService } from '@/services/StorageService'
import { settingsStore } from '@/stores/settingsStore'
import { toastStore } from '@/stores/toastStore'
import {
  Bell,
  BookOpen,
  Bug,
  CircleQuestionMark,
  Database,
  ExternalLink,
  Eye,
  Heart,
  HelpCircle,
  Lightbulb,
  Lock,
  RefreshCw,
  Shield,
  Star,
} from '@/utils/icons'

interface Props {
  activeTab?: string
}

let { activeTab = $bindable() }: Props = $props()

let settings = $derived($settingsStore)
let notificationsEnabled = $state(true)

// Load notification preference on mount
$effect(() => {
  StorageService.getPreferences().then((prefs) => {
    notificationsEnabled = prefs.notifications
  })
})

async function handleDisableProxyOnStartupToggle(checked: boolean) {
  await settingsStore.updateSettings({ disableProxyOnStartup: checked })
  toastStore.show(
    checked
      ? I18nService.getMessage('proxyDisabledOnStartup')
      : I18nService.getMessage('proxyPersistOnStartup'),
    'success'
  )
}

async function handleAutoReloadToggle(checked: boolean) {
  await settingsStore.updateSettings({ autoReloadOnProxySwitch: checked })
  toastStore.show(
    checked
      ? I18nService.getMessage('autoReloadEnabled')
      : I18nService.getMessage('autoReloadDisabled'),
    'success'
  )
}

async function handleNotificationsToggle(checked: boolean) {
  notificationsEnabled = checked
  await StorageService.savePreferences({ notifications: checked })
  toastStore.show(
    checked
      ? I18nService.getMessage('systemNotificationsEnabled')
      : I18nService.getMessage('systemNotificationsDisabled'),
    'success'
  )
}

async function handleShowQuickSettingsToggle(checked: boolean) {
  await settingsStore.updateSettings({ showQuickSettings: checked })
  toastStore.show(
    checked
      ? I18nService.getMessage('showQuickSettingsEnabled')
      : I18nService.getMessage('showQuickSettingsDisabled'),
    'success'
  )
}
</script>

<div class="py-7 space-y-8">
  <!-- Proxy Behavior Section -->
  <section>
    <SectionHeader
      icon={Shield}
      title={I18nService.getMessage('settingsProxyBehavior')}
      iconColor="blue"
    />

    <div
      class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 shadow-xs overflow-hidden"
    >
      <!-- Disable Proxy on Startup -->
      <div class="px-4 py-3.5 flex items-center justify-between gap-4">
        <div class="flex items-start gap-3 flex-1 min-w-0">
          <div
            class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5"
          >
            <Shield size={16} />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <label
                class="text-sm font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
                for="disableProxyOnStartupToggle"
              >
                {I18nService.getMessage('disableProxyOnStartup')}
              </label>
              <Tooltip text={I18nService.getMessage('tooltipDisableOnStartup')} position="top">
                <CircleQuestionMark size={14} class="text-slate-400 dark:text-slate-500" />
              </Tooltip>
            </div>
            <Text as="p" size="xs" color="muted" classes="mt-0.5">
              {I18nService.getMessage('disableProxyOnStartupDescription')}
            </Text>
          </div>
        </div>
        <ToggleSwitch
          id="disableProxyOnStartupToggle"
          checked={settings.disableProxyOnStartup}
          onchange={handleDisableProxyOnStartupToggle}
          aria-label="Toggle disable proxy on startup"
        />
      </div>

      <!-- Auto-reload on proxy switch -->
      <div class="px-4 py-3.5 flex items-center justify-between gap-4">
        <div class="flex items-start gap-3 flex-1 min-w-0">
          <div
            class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5"
          >
            <RefreshCw size={16} />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <label
                class="text-sm font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
                for="autoReloadToggle"
              >
                {I18nService.getMessage('autoReloadOnProxySwitch')}
              </label>
              <Tooltip text={I18nService.getMessage('tooltipAutoReload')} position="top">
                <CircleQuestionMark size={14} class="text-slate-400 dark:text-slate-500" />
              </Tooltip>
            </div>
            <Text as="p" size="xs" color="muted" classes="mt-0.5">
              {I18nService.getMessage('autoReloadOnProxySwitchDescription')}
            </Text>
          </div>
        </div>
        <ToggleSwitch
          id="autoReloadToggle"
          checked={settings.autoReloadOnProxySwitch}
          onchange={handleAutoReloadToggle}
          aria-label="Toggle auto-reload on proxy switch"
        />
      </div>

      <!-- System Notifications -->
      <div class="px-4 py-3.5 flex items-center justify-between gap-4">
        <div class="flex items-start gap-3 flex-1 min-w-0">
          <div
            class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5"
          >
            <Bell size={16} />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <label
                class="text-sm font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
                for="notificationsToggle"
              >
                {I18nService.getMessage('systemNotifications')}
              </label>
              <Tooltip text={I18nService.getMessage('systemNotificationsTooltip')} position="top">
                <CircleQuestionMark size={14} class="text-slate-400 dark:text-slate-500" />
              </Tooltip>
            </div>
            <Text as="p" size="xs" color="muted" classes="mt-0.5">
              {I18nService.getMessage('systemNotificationsDescription')}
            </Text>
          </div>
        </div>
        <ToggleSwitch
          id="notificationsToggle"
          checked={notificationsEnabled}
          onchange={handleNotificationsToggle}
          aria-label="Toggle system notifications"
        />
      </div>

      <!-- Show Quick Settings -->
      <div class="px-4 py-3.5 flex items-center justify-between gap-4">
        <div class="flex items-start gap-3 flex-1 min-w-0">
          <div
            class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5"
          >
            <Eye size={16} />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <label
                class="text-sm font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
                for="showQuickSettingsToggle"
              >
                {I18nService.getMessage('showQuickSettings')}
              </label>
              <Tooltip text={I18nService.getMessage('showQuickSettingsTooltip')} position="top">
                <CircleQuestionMark size={14} class="text-slate-400 dark:text-slate-500" />
              </Tooltip>
            </div>
            <Text as="p" size="xs" color="muted" classes="mt-0.5">
              {I18nService.getMessage('showQuickSettingsDescription')}
            </Text>
          </div>
        </div>
        <ToggleSwitch
          id="showQuickSettingsToggle"
          checked={settings.showQuickSettings}
          onchange={handleShowQuickSettingsToggle}
          aria-label="Toggle show quick settings"
        />
      </div>
    </div>
  </section>

  <!-- Data Management Section -->
  <section>
    <SectionHeader
      icon={Database}
      title={I18nService.getMessage('settingsDataManagement')}
      iconColor="blue"
    />
    <BackupRestore
      onRestore={async () => {
        await settingsStore.reloadSettings()
        // Re-apply the active proxy to Chrome so the live connection matches
        // the restored/imported settings.
        await settingsStore.reconcileActiveProxy()
        // Switch to Proxy Configs tab to show the restored proxies
        if (activeTab !== undefined) {
          activeTab = 'proxy-configs'
        }
      }}
    />
  </section>

  <!-- Help & Resources Section (compact, lower visual weight than core settings) -->
  <section>
    <SectionHeader
      icon={HelpCircle}
      title={I18nService.getMessage('aboutHelpResources')}
      iconColor="slate"
    />

    <div
      class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
    >
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-sm">
        <a
          href="https://github.com/navbytes/pacify"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          <ExternalLink size={14} class="text-slate-400 dark:text-slate-500" />
          <span>{I18nService.getMessage('aboutViewOnGithub')}</span>
        </a>

        <a
          href="https://github.com/navbytes/pacify#readme"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          <BookOpen size={14} class="text-slate-400 dark:text-slate-500" />
          <span>{I18nService.getMessage('aboutDocumentation')}</span>
        </a>

        <a
          href="https://github.com/navbytes/pacify/issues"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          <Bug size={14} class="text-slate-400 dark:text-slate-500" />
          <span>{I18nService.getMessage('aboutReportIssue')}</span>
        </a>

        <a
          href="https://github.com/navbytes/pacify/issues/new?labels=enhancement&template=feature_request.md"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          <Lightbulb size={14} class="text-slate-400 dark:text-slate-500" />
          <span>{I18nService.getMessage('aboutFeatureRequest')}</span>
        </a>

        <a
          href="https://chromewebstore.google.com/detail/pacify-the-proxy-manager/kgepmkaldicdcljckhamnhkigddnbcbd/reviews"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          <Star size={14} class="text-slate-400 dark:text-slate-500" />
          <span>{I18nService.getMessage('rateExtension') || 'Rate Extension'}</span>
        </a>

        <a
          href="https://github.com/sponsors/navbytes"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          <Heart size={14} class="text-slate-400 dark:text-slate-500" />
          <span>{I18nService.getMessage('supportProject') || 'Support Project'}</span>
        </a>
      </div>

      <div
        class="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
      >
        <div class="flex items-center gap-1.5">
          <Lock size={12} class="text-slate-400 dark:text-slate-500" />
          <a
            href="/privacy.html"
            class="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 underline underline-offset-2 transition-colors"
          >
            {I18nService.getMessage('privacyPolicy') || 'Privacy Policy'}
          </a>
        </div>
      </div>
    </div>
  </section>
</div>
