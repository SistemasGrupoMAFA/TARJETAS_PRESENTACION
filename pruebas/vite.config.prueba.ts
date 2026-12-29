// Pruebas locales sin tenant: MSAL y fetch emulados. No forma parte de la entrega.
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

const mockMsal: Plugin = {
  name: 'mock-msal',
  enforce: 'pre',
  async resolveId(fuente, importador) {
    if (!importador || !/auth\/msal$/.test(fuente)) return null
    return resolve(__dirname, 'msal.mock.ts')
  },
  transformIndexHtml: { order: 'post', handler(html: string) {
    return html.replace(/<script type="module" src="\/src\/main\.tsx[^"]*">/, (m) => `<script type="module" src="/pruebas/fetch.mock.ts"></script>\n    ${m}`)
  } },
}

export default defineConfig({ root: resolve(__dirname, '..'), plugins: [mockMsal, react()], server: { port: 5199 } })
