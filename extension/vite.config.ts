import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const root = resolve(import.meta.dirname)

export default defineConfig({
  root,
  build: {
    modulePreload: false,
    outDir: resolve(root, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        background: resolve(root, 'src/background.ts'),
        popup: resolve(root, 'src/popup/popup.html'),
        options: resolve(root, 'src/options/options.html'),
        collector: resolve(root, 'src/collector/collector.html'),
      },
      output: {
        entryFileNames: chunk => chunk.name === 'background' ? 'src/background.js' : 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
  plugins: [{
    name: 'copy-extension-static-files',
    closeBundle() {
      const dist = resolve(root, 'dist')
      mkdirSync(resolve(dist, 'src'), { recursive: true })
      mkdirSync(resolve(dist, 'icons'), { recursive: true })
      copyFileSync(resolve(root, 'manifest.json'), resolve(dist, 'manifest.json'))
      copyFileSync(resolve(root, 'src/main-world-interceptor.js'), resolve(dist, 'src/main-world-interceptor.js'))
      copyFileSync(resolve(root, 'src/bridge.js'), resolve(dist, 'src/bridge.js'))
      copyFileSync(resolve(root, 'icons/icon.svg'), resolve(dist, 'icons/icon.svg'))
      rmSync(resolve(dist, '.vite'), { recursive: true, force: true })
    },
  }],
})
