import type { CapacitorConfig } from '@capacitor/cli'

// Fase nativa (aún no): antes de `npx cap add android|ios` cambiar MSAL por autenticación nativa.
const config: CapacitorConfig = {
  appId: 'mx.grupomafa.altasactivos',
  appName: 'Altas y Activos',
  webDir: 'dist',
}
export default config
