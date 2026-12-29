import {
  PublicClientApplication, InteractionRequiredAuthError, type AccountInfo, type Configuration,
} from '@azure/msal-browser'
import config from '../config'

const msalConfig: Configuration = {
  auth: {
    clientId: config.msal.clientId,
    authority: `https://login.microsoftonline.com/${config.msal.tenantId}`,
    redirectUri: config.msal.redirectUri || window.location.origin,
    postLogoutRedirectUri: config.msal.redirectUri || window.location.origin,
  },
  cache: { cacheLocation: 'localStorage' },
}

export const SCOPES_GRAPH = ['User.Read', 'User.ReadBasic.All', 'Sites.ReadWrite.All']
export const SCOPES_SP = [`https://${config.sharepoint.host}/AllSites.Write`]
/** Permisos elevados: se piden solo al usarlos (crear listas, leer licencias del tenant). */
export const SCOPES_ADMIN_LISTAS = ['Sites.Manage.All']
export const SCOPES_ADMIN_LICENCIAS = ['Organization.Read.All']
/** SharePoint: índices, ajustes de listas, vistas, grupos y permisos (Configurar sitio y Perfiles). */
export const SCOPES_SP_ADMIN = [`https://${config.sharepoint.host}/AllSites.FullControl`]

export const msal = new PublicClientApplication(msalConfig)

let listo: Promise<AccountInfo | null> | null = null
/** Solo puede haber una redirección a Microsoft a la vez. */
let redirigiendo = false
const NUNCA = <T>() => new Promise<T>(() => {})

/** Borra la marca de "interacción en curso" que deja un inicio de sesión que no terminó. */
function limpiarInteraccion() {
  for (const almacen of [sessionStorage, localStorage]) {
    try {
      for (const k of Object.keys(almacen)) if (k.includes('interaction.status')) almacen.removeItem(k)
    } catch { /* sin almacenamiento */ }
  }
}

const enCurso = (e: unknown) => (e as { errorCode?: string } | null)?.errorCode === 'interaction_in_progress'

/** Lanza una redirección una sola vez; si quedó una marca vieja, la limpia y reintenta. */
async function redirigir(f: () => Promise<void>): Promise<never> {
  if (redirigiendo) return NUNCA()
  redirigiendo = true
  try {
    await f()
  } catch (e) {
    if (!enCurso(e)) { redirigiendo = false; throw e }
    limpiarInteraccion()
    try { await f() } catch (e2) { redirigiendo = false; throw e2 }
  }
  return NUNCA() // la página se va a Microsoft
}

/** Inicializa MSAL y procesa el regreso del redirect. Devuelve la cuenta activa o null. */
export function iniciarMsal(): Promise<AccountInfo | null> {
  listo ??= (async () => {
    await msal.initialize()
    let r = null
    try {
      r = await msal.handleRedirectPromise()
    } catch (e) {
      // Un regreso con error (p. ej. URI de redirección o permiso rechazado): se limpia para poder reintentar.
      limpiarInteraccion()
      throw e
    }
    if (r?.account) msal.setActiveAccount(r.account)
    const cuenta = msal.getActiveAccount() ?? msal.getAllAccounts()[0] ?? null
    if (cuenta) msal.setActiveAccount(cuenta)
    return cuenta
  })().catch((e) => { listo = null; throw e })
  return listo
}

export async function iniciarSesion(): Promise<void> {
  await iniciarMsal().catch(() => null) // termina de procesar cualquier regreso pendiente
  // extraScopesToConsent pide de una vez el consentimiento de SharePoint para no redirigir otra vez después.
  await redirigir(() => msal.loginRedirect({ scopes: SCOPES_GRAPH, extraScopesToConsent: SCOPES_SP, prompt: 'select_account' }))
}

export async function cerrarSesion(): Promise<void> {
  await redirigir(() => msal.logoutRedirect({ account: msal.getActiveAccount() ?? undefined }))
}

export async function obtenerToken(scopes: string[]): Promise<string> {
  if (redirigiendo) return NUNCA()
  const account = msal.getActiveAccount()
  if (!account) throw new Error('No hay sesión')
  try {
    return (await msal.acquireTokenSilent({ scopes, account })).accessToken
  } catch (e) {
    // Varias llamadas en paralelo pueden llegar aquí a la vez: solo la primera redirige.
    if (e instanceof InteractionRequiredAuthError || enCurso(e)) {
      return redirigir(() => msal.acquireTokenRedirect({ scopes, account }))
    }
    throw e
  }
}

export function rolesDelToken(): string[] {
  const claims = msal.getActiveAccount()?.idTokenClaims as { roles?: string[] } | undefined
  return claims?.roles ?? []
}
