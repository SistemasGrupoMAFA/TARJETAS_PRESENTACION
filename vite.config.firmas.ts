// Construye la versión local de Firmas como un solo archivo HTML (dist-firmas/Firmas_MAFA.html).
// npm run build:firmas
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { rename } from 'node:fs/promises'

const renombrar: Plugin = {
  name: 'renombrar-firmas',
  apply: 'build',
  async closeBundle() { await rename('dist-firmas/firmas-local.html', 'dist-firmas/Firmas_MAFA.html').catch(() => undefined) },
}

export default defineConfig({
  plugins: [react(), viteSingleFile({ removeViteModuleLoader: true }), renombrar],
  publicDir: false,
  build: {
    outDir: 'dist-firmas',
    emptyOutDir: true,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    chunkSizeWarningLimit: 10000,
    rollupOptions: { input: 'firmas-local.html' },
  },
})
