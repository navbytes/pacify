import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { resolve } from 'path'
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  copyFileSync,
  renameSync,
  rmSync,
} from 'fs'

// Check if running with Bun for optimized file operations
const isBun = typeof Bun !== 'undefined'

// Helper to copy manifest and assets
function copyAssets() {
  return {
    name: 'copy-assets',
    async buildEnd() {
      try {
        // Copy manifest - use Bun's faster file API if available
        const manifest = isBun
          ? await Bun.file('manifest.json').text()
          : readFileSync('manifest.json', 'utf-8')
        this.emitFile({
          type: 'asset',
          fileName: 'manifest.json',
          source: manifest,
        })

        // Copy icons
        const icons = ['icon16.png', 'icon48.png', 'icon128.png']
        for (const icon of icons) {
          try {
            const iconPath = resolve(import.meta.dirname, 'icons', icon)
            if (existsSync(iconPath)) {
              // Use Bun's optimized file reading if available
              const source = isBun ? await Bun.file(iconPath).arrayBuffer() : readFileSync(iconPath)
              this.emitFile({
                type: 'asset',
                fileName: `icons/${icon}`,
                source,
              })
            } else {
              console.warn(`Warning: Icon ${icon} not found at ${iconPath}`)
            }
          } catch (error) {
            console.warn(`Warning: Error copying icon ${icon}:`, error)
          }
        }

        // Copy _locales directory
        const localesDir = resolve(import.meta.dirname, '_locales')
        if (existsSync(localesDir)) {
          const locales = readdirSync(localesDir)
          for (const locale of locales) {
            const messagesPath = resolve(localesDir, locale, 'messages.json')
            if (existsSync(messagesPath)) {
              // Use Bun's optimized file reading if available
              const source = isBun
                ? await Bun.file(messagesPath).arrayBuffer()
                : readFileSync(messagesPath)
              this.emitFile({
                type: 'asset',
                fileName: `_locales/${locale}/messages.json`,
                source,
              })
            }
          }
        }
      } catch (error) {
        console.error('Error copying assets:', error)
      }
    },
  }
}

// Plugin to flatten HTML output to the dist root.
//
// The Chrome extension manifest expects popup.html / options.html / privacy.html
// at the extension root, but vite emits HTML entries at their source-relative
// path (dist/src/<area>/<name>.html). vite 8 / Rolldown — unlike vite 7 / Rollup —
// ignores reassigning or deleting keys on the in-memory `bundle` map inside
// generateBundle (it warns "assigns to bundle variable ... not supported by
// Rolldown"), which silently dropped the HTML from the output. We instead move
// the files on disk in writeBundle, after Rolldown has written them — a hook it
// fully supports. The emitted markup already uses root-absolute asset URLs
// (/assets/*.js, /assets/*.css) that resolve from the extension root once the
// HTML lives at the dist root, so no reference rewriting is required.
function flattenHtmlOutput() {
  return {
    name: 'flatten-html-output',
    enforce: 'post' as const,
    writeBundle(outputOptions: { dir?: string }) {
      const outDir = outputOptions.dir ?? 'dist'
      const htmlMoves: Record<string, string> = {
        'src/popup/popup.html': 'popup.html',
        'src/options/options.html': 'options.html',
        'src/privacy/privacy.html': 'privacy.html',
      }

      for (const [oldRelPath, newRelPath] of Object.entries(htmlMoves)) {
        const from = resolve(outDir, oldRelPath)
        const to = resolve(outDir, newRelPath)
        if (existsSync(from)) {
          renameSync(from, to)
        }
      }

      // Drop the now-empty nested src/ scaffold left behind in the output.
      const nestedSrcDir = resolve(outDir, 'src')
      if (existsSync(nestedSrcDir)) {
        rmSync(nestedSrcDir, { recursive: true, force: true })
      }
    },
  }
}

// Helper to setup development environment
function setupDevEnvironment() {
  return {
    name: 'setup-dev-environment',
    async buildStart() {
      if (process.env.NODE_ENV === 'development') {
        try {
          console.log(
            isBun ? '⚡ Using Bun optimized file operations' : '📁 Using Node.js file operations'
          )
          // Create dev directory if it doesn't exist
          if (!existsSync('dev')) {
            mkdirSync('dev')
          }

          // Copy manifest with development modifications
          const manifestText = isBun
            ? await Bun.file('manifest.json').text()
            : readFileSync('manifest.json', 'utf-8')
          const manifest = JSON.parse(manifestText)
          const devManifest = {
            ...manifest,
            name: `[DEV] ${manifest.name}`,
            content_security_policy: {
              extension_pages:
                "script-src 'self' 'wasm-unsafe-eval' http://localhost:*; object-src 'self'",
            },
          }
          const devManifestJson = JSON.stringify(devManifest, null, 2)
          if (isBun) {
            await Bun.write('dev/manifest.json', devManifestJson)
          } else {
            writeFileSync('dev/manifest.json', devManifestJson)
          }

          // Copy icons with dev overlay
          if (!existsSync('dev/icons')) {
            mkdirSync('dev/icons')
          }

          const icons = ['icon16.png', 'icon48.png', 'icon128.png']
          for (const icon of icons) {
            const iconPath = resolve(import.meta.dirname, 'icons', icon)
            if (existsSync(iconPath)) {
              copyFileSync(iconPath, `dev/icons/${icon}`)
              // Here you could also modify the icon to show it's a dev version
              // e.g., add a colored overlay
            }
          }

          // Copy _locales
          if (!existsSync('dev/_locales')) {
            mkdirSync('dev/_locales', { recursive: true })
          }

          const localesDir = resolve(import.meta.dirname, '_locales')
          if (existsSync(localesDir)) {
            const locales = readdirSync(localesDir)
            for (const locale of locales) {
              if (!existsSync(`dev/_locales/${locale}`)) {
                mkdirSync(`dev/_locales/${locale}`, { recursive: true })
              }

              const messagesPath = resolve(localesDir, locale, 'messages.json')
              if (existsSync(messagesPath)) {
                copyFileSync(messagesPath, `dev/_locales/${locale}/messages.json`)
              }
            }
          }

          console.log('✅ Development environment set up successfully')
        } catch (error) {
          console.error('Error setting up dev environment:', error)
        }
      }
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const isProduction = mode === 'production'
  const isDevelopment = mode === 'development'

  return {
    plugins: [
      svelte(),
      isProduction ? copyAssets() : setupDevEnvironment(),
      isProduction ? flattenHtmlOutput() : null,
    ].filter(Boolean),
    resolve: {
      alias: {
        '@': resolve(import.meta.dirname, 'src'),
      },
      // Force deduplication of CodeMirror packages to prevent multiple instances
      dedupe: [
        '@codemirror/state',
        '@codemirror/view',
        '@codemirror/language',
        '@codemirror/commands',
        '@codemirror/autocomplete',
        'codemirror',
      ],
    },
    define: {
      __APP_VERSION__: JSON.stringify(process.env.npm_package_version || '1.27.0'),
      __DEV_MODE__: JSON.stringify(!isProduction),
    },
    build: {
      target: 'esnext',
      // Chrome supports modulepreload natively; the polyfill adds an extra
      // fetch before the popup's load event.
      modulePreload: { polyfill: false },
      rollupOptions: {
        input: {
          popup: resolve(import.meta.dirname, 'src/popup/popup.html'),
          options: resolve(import.meta.dirname, 'src/options/options.html'),
          privacy: resolve(import.meta.dirname, 'src/privacy/privacy.html'),
          background: resolve(import.meta.dirname, 'src/background/background.ts'),
        },
        output: {
          dir: isProduction ? 'dist' : 'dev',
          entryFileNames: 'assets/[name].js',
          chunkFileNames: 'assets/[name].[hash].js',
          assetFileNames: ({ name }) => {
            // Keep HTML files at root of assets folder
            if (name?.endsWith('.html')) {
              return 'assets/[name].[ext]'
            }
            return 'assets/[name].[hash].[ext]'
          },
        },
      },
      outDir: isProduction ? 'dist' : 'dev',
      emptyOutDir: true,
      // Sourcemaps are disabled in production for smaller build sizes.
      // Enable in development for better debugging experience.
      sourcemap: !isProduction,
      minify: isProduction,
      assetsInlineLimit: 0,
      cssCodeSplit: true,
      reportCompressedSize: isProduction,
    },
    server: {
      port: 5173,
      strictPort: true,
      hmr: {
        port: 5173,
        clientPort: 5173,
      },
      watch: {
        // Watch for changes in the source files
        ignored: ['**/node_modules/**', '**/dist/**', '**/dev/**'],
      },
    },
    worker: {
      format: 'es',
    },
  }
})
