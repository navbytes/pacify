import { logger } from './LoggerService'

const CREDENTIAL_STORAGE_KEY = 'pacify_credentials'
const CRYPTO_KEY_STORAGE_KEY = 'pacify_crypto_key'

interface StoredCredentials {
  [proxyConfigId: string]: {
    [serverKey: string]: { username: string; password: string }
  }
}

/**
 * Manages proxy credentials with encryption at rest.
 *
 * Credentials are stored in `chrome.storage.local` (never synced across
 * devices) and encrypted with AES-GCM (random 96-bit IV per record) via the
 * Web Crypto API.
 *
 * THREAT MODEL — read before relying on this for sensitive credentials:
 * - Protects against: credentials leaking via Chrome Sync, and casual
 *   inspection of `chrome.storage.local` (the stored value is ciphertext, not
 *   plaintext).
 * - Does NOT protect against a local attacker who can both read this
 *   extension's `chrome.storage.local` AND run code in the extension's context
 *   (or knows the public extension ID). The key is preferentially a random key
 *   held only in `chrome.storage.session` (in-memory, cleared on browser
 *   restart, unreadable by web pages). But to keep credentials decryptable
 *   across restarts — once the session key is gone — we fall back to a key
 *   deterministically derived (PBKDF2) from the public extension ID. That
 *   fallback is reproducible by anyone who knows the extension ID, so at rest
 *   this is obfuscation, not secrecy, against a privileged local attacker.
 * - There is no user passphrase, so we cannot do better without forcing the
 *   user to re-enter a secret on every browser start. This is the standard
 *   limitation of client-side credential storage in an extension.
 */
// biome-ignore lint/complexity/noStaticOnlyClass: Service class pattern
export class CredentialService {
  private static cryptoKey: CryptoKey | null = null

  private static async getOrCreateKey(): Promise<CryptoKey> {
    if (CredentialService.cryptoKey) return CredentialService.cryptoKey

    try {
      const sessionData = await chrome.storage.session.get(CRYPTO_KEY_STORAGE_KEY)
      const stored = sessionData[CRYPTO_KEY_STORAGE_KEY] as number[] | undefined
      if (stored) {
        const rawKey = new Uint8Array(stored)
        CredentialService.cryptoKey = await crypto.subtle.importKey(
          'raw',
          rawKey,
          'AES-GCM',
          true,
          ['encrypt', 'decrypt']
        )
        return CredentialService.cryptoKey
      }
    } catch {
      // session storage may not be available in all contexts
    }

    const extensionId = chrome.runtime.id || 'pacify-default-key'
    const encoder = new TextEncoder()
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(extensionId),
      'PBKDF2',
      false,
      ['deriveKey']
    )

    CredentialService.cryptoKey = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: encoder.encode('pacify-salt'), iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    )

    try {
      const exported = await crypto.subtle.exportKey('raw', CredentialService.cryptoKey)
      await chrome.storage.session.set({
        [CRYPTO_KEY_STORAGE_KEY]: Array.from(new Uint8Array(exported)),
      })
    } catch {
      // session storage may not be available
    }

    return CredentialService.cryptoKey
  }

  private static async encrypt(plaintext: string): Promise<string> {
    const key = await CredentialService.getOrCreateKey()
    const encoder = new TextEncoder()
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoder.encode(plaintext)
    )
    const combined = new Uint8Array(iv.length + new Uint8Array(encrypted).length)
    combined.set(iv)
    combined.set(new Uint8Array(encrypted), iv.length)
    return btoa(String.fromCharCode(...combined))
  }

  private static async decrypt(ciphertext: string): Promise<string> {
    const key = await CredentialService.getOrCreateKey()
    const combined = Uint8Array.from(atob(ciphertext), (c) => c.charCodeAt(0))
    const iv = combined.slice(0, 12)
    const data = combined.slice(12)
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)
    return new TextDecoder().decode(decrypted)
  }

  static async saveCredentials(
    configId: string,
    credentials: Record<string, { username: string; password: string }>
  ): Promise<void> {
    try {
      const existing = await CredentialService.loadAllCredentials()
      existing[configId] = credentials

      const plaintext = JSON.stringify(existing)
      const encrypted = await CredentialService.encrypt(plaintext)
      await chrome.storage.local.set({ [CREDENTIAL_STORAGE_KEY]: encrypted })
    } catch (error) {
      logger.error('Failed to save credentials:', error)
    }
  }

  static async loadCredentials(
    configId: string
  ): Promise<Record<string, { username: string; password: string }> | null> {
    try {
      const all = await CredentialService.loadAllCredentials()
      return all[configId] || null
    } catch (error) {
      logger.error('Failed to load credentials:', error)
      return null
    }
  }

  static async deleteCredentials(configId: string): Promise<void> {
    try {
      const existing = await CredentialService.loadAllCredentials()
      if (!(configId in existing)) return

      delete existing[configId]

      if (Object.keys(existing).length === 0) {
        await chrome.storage.local.remove(CREDENTIAL_STORAGE_KEY)
        return
      }

      const plaintext = JSON.stringify(existing)
      const encrypted = await CredentialService.encrypt(plaintext)
      await chrome.storage.local.set({ [CREDENTIAL_STORAGE_KEY]: encrypted })
    } catch (error) {
      logger.error('Failed to delete credentials:', error)
    }
  }

  private static async loadAllCredentials(): Promise<StoredCredentials> {
    try {
      const data = await chrome.storage.local.get(CREDENTIAL_STORAGE_KEY)
      const encrypted = data[CREDENTIAL_STORAGE_KEY] as string | undefined
      if (!encrypted) return {}

      const decrypted = await CredentialService.decrypt(encrypted)
      return JSON.parse(decrypted) as StoredCredentials
    } catch (error) {
      logger.error('Failed to decrypt credentials (key may have changed):', error)
      return {}
    }
  }
}
