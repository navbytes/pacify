import type { AppSettings, ProxyConfig } from '@/interfaces'
import { I18nService } from './i18n/i18nService'
import { detectSource } from './import/detectSource'
import { StorageService } from './StorageService'

// Maximum allowed file size for settings restore (1MB)
const MAX_SETTINGS_FILE_SIZE = 1024 * 1024

// biome-ignore lint/complexity/noStaticOnlyClass: Service class pattern provides namespace and consistent API
export class SettingsWriter {
  static async saveSettings(settings: AppSettings): Promise<void> {
    await StorageService.saveSettings(settings)
    // No need to invalidate cache - StorageService handles this internally
  }

  static async updateSettings(partialSettings: Partial<AppSettings>): Promise<void> {
    const currentSettings = await StorageService.getSettings()
    const updatedSettings = { ...currentSettings, ...partialSettings }
    await SettingsWriter.saveSettings(updatedSettings)
  }

  static async addPACScript(script: Omit<ProxyConfig, 'id'>): Promise<void> {
    const settings = await StorageService.getSettings()
    const newScript: ProxyConfig = { ...script, id: crypto.randomUUID() }
    settings.proxyConfigs.push(newScript)
    await SettingsWriter.saveSettings(settings)
  }

  static async updatePACScript(script: ProxyConfig): Promise<void> {
    const settings = await StorageService.getSettings()
    const index = settings.proxyConfigs.findIndex((s) => s.id === script.id)
    if (index !== -1) {
      settings.proxyConfigs[index] = script
      await SettingsWriter.saveSettings(settings)
    }
  }

  static async deletePACScript(id: string): Promise<void> {
    const settings = await StorageService.getSettings()
    settings.proxyConfigs = settings.proxyConfigs.filter((s) => s.id !== id)
    if (settings.activeScriptId === id) {
      settings.activeScriptId = null
    }
    await SettingsWriter.saveSettings(settings)
    await StorageService.cleanupConfigData(id)
  }

  static async toggleQuickSwitch(enabled: boolean): Promise<void> {
    const settings = await StorageService.getSettings()
    settings.quickSwitchEnabled = enabled
    await SettingsWriter.saveSettings(settings)
  }
  public static async updateAllScripts(scripts: ProxyConfig[]): Promise<void> {
    const settings = await StorageService.getSettings()
    settings.proxyConfigs = scripts
    await SettingsWriter.saveSettings(settings)
  }
  public static async updateScriptQuickSwitch(id: string, enabled: boolean): Promise<void> {
    const settings = await StorageService.getSettings()
    const script = settings.proxyConfigs.find((s) => s.id === id)
    if (script) {
      await SettingsWriter.updatePACScript({ ...script, quickSwitch: enabled })
    }
  }

  static async backupSettings(): Promise<void> {
    let url: string | null = null
    let link: HTMLAnchorElement | null = null

    try {
      const settings = await StorageService.getSettings()
      const dataStr = JSON.stringify(settings, null, 2)
      const blob = new Blob([dataStr], { type: 'application/json' })
      url = URL.createObjectURL(blob)

      // Create a temporary link for downloading
      link = document.createElement('a')
      link.href = url
      link.download = `pacify-settings-backup-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(link)
      link.click()
    } finally {
      // Clean up DOM and revoke URL even if an error occurs
      if (link && document.body.contains(link)) {
        document.body.removeChild(link)
      }
      if (url) {
        URL.revokeObjectURL(url)
      }
    }
  }

  static async restoreSettings(file: File): Promise<void> {
    // Validate file size to prevent DoS
    if (file.size > MAX_SETTINGS_FILE_SIZE) {
      throw new Error(
        I18nService.getMessage('settingsFileTooLarge', String(MAX_SETTINGS_FILE_SIZE / 1024))
      )
    }

    // Validate file type
    if (file.type && file.type !== 'application/json' && !file.name.endsWith('.json')) {
      throw new Error(I18nService.getMessage('invalidFileType'))
    }

    try {
      const fileContent = await file.text()

      // Parse JSON with error handling
      let settings: AppSettings
      try {
        settings = JSON.parse(fileContent)
      } catch {
        throw new Error(I18nService.getMessage('invalidJsonFormat'))
      }

      // Comprehensive validation of settings structure
      if (!settings || typeof settings !== 'object') {
        throw new Error(I18nService.getMessage('settingsMustBeObject'))
      }

      if (!Array.isArray(settings.proxyConfigs)) {
        // The file parsed as JSON but isn't a PACify backup. If it looks like a
        // SwitchyOmega/FoxyProxy/PAC export, steer the user to the Import flow.
        const detected = detectSource(fileContent).type
        if (detected === 'switchyomega' || detected === 'foxyproxy' || detected === 'pac') {
          throw new Error(I18nService.getMessage('restoreUseImportInstead'))
        }
        throw new Error(I18nService.getMessage('invalidProxyConfigsArray'))
      }

      if (typeof settings.quickSwitchEnabled !== 'boolean') {
        throw new Error(I18nService.getMessage('invalidQuickSwitchEnabled'))
      }

      if (
        settings.disableProxyOnStartup !== undefined &&
        typeof settings.disableProxyOnStartup !== 'boolean'
      ) {
        throw new Error(I18nService.getMessage('invalidDisableProxyOnStartup'))
      }

      if (
        settings.autoReloadOnProxySwitch !== undefined &&
        typeof settings.autoReloadOnProxySwitch !== 'boolean'
      ) {
        throw new Error(I18nService.getMessage('invalidAutoReloadOnProxySwitch'))
      }

      if (
        settings.activeScriptId !== undefined &&
        settings.activeScriptId !== null &&
        typeof settings.activeScriptId !== 'string'
      ) {
        throw new Error(I18nService.getMessage('invalidActiveScriptId'))
      }

      // Validate each proxy config
      for (const config of settings.proxyConfigs) {
        if (!config || typeof config !== 'object') {
          throw new Error(I18nService.getMessage('invalidProxyConfiguration'))
        }
        if (typeof config.name !== 'string' || !config.name.trim()) {
          throw new Error(I18nService.getMessage('proxyMustHaveName'))
        }
        if (typeof config.mode !== 'string') {
          throw new Error(I18nService.getMessage('proxyMustHaveMode'))
        }
      }

      // Ensure new fields have default values if missing
      settings.disableProxyOnStartup = settings.disableProxyOnStartup ?? false
      settings.autoReloadOnProxySwitch = settings.autoReloadOnProxySwitch ?? false

      // Update the settings in storage
      await SettingsWriter.saveSettings(settings)
    } catch (error) {
      // Re-throw with original message if it's already an Error with a message
      if (error instanceof Error && error.message) {
        throw error
      }
      throw new Error(I18nService.getMessage('failedToRestoreSettingsGeneric'))
    }
  }
}
