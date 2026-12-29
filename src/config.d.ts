// Tipos de config.js. Las claves opcionales llevan ? para que una clave faltante no rompa el build.
export interface ListaExterna { lista: string; columna?: string }

export interface Config {
  app?: { nombre?: string; version?: string }
  msal: { clientId: string; tenantId: string; redirectUri?: string }
  sharepoint: { host: string; sitio: string }
  roles?: { administrador?: string; capitalHumano?: string }
  externas?: { EMPRESAS?: ListaExterna; PUESTOS?: ListaExterna; PROYECTOS?: ListaExterna }
  permisos?: { grupoAdministradores?: string; grupoCapitalHumano?: string }
  migracion?: { catalogo?: string; movimientos?: string }
  zonaHoraria?: string
  log?: { habilitado?: boolean }
}

declare const config: Config
export default config
