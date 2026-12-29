import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icono.svg'],
      manifest: {
        name: 'Altas y Activos · Grupo MAFA',
        short_name: 'Altas y Activos',
        description: 'Altas de personal, inventario y responsivas',
        theme_color: '#a8261f',
        background_color: '#ffffff',
        display: 'standalone',
        lang: 'es-MX',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['firmas/**'], // el fondo de firma (1.3 MB) se descarga solo al usar Firmas
        navigateFallbackDenylist: [/^\/api\//, /^\/salud/],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  server: { port: 5173, host: true },
  build: { chunkSizeWarningLimit: 1500 },
})
