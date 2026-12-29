// Estado de sesión fuera de React (useSyncExternalStore) y reglas de acceso.
// Roles efectivos = app roles de Entra ID (claim "roles") + perfiles del panel (CONFIG_ALTAS). Se suman.
// Administrador: todo el módulo y la gestión de perfiles. Los demás roles son secundarios.
import { useSyncExternalStore } from 'react'
import config from '../config'
import { iniciarMsal, rolesDelToken } from '../auth/msal'
import { graph } from './graph'
import { leerPerfilesPanel } from './configuracion'
import { ErrorPermiso } from './errores'
import { log, usuarioLog } from './log'

export interface Roles { administrador: boolean; capitalHumano: boolean }
/** De dónde viene cada rol: Entra ID o el panel de perfiles. */
export interface OrigenRoles { entra: Roles; panel: Roles }
export interface Usuario { id: string; nombre: string; correo: string }
export interface Sesion {
  estado: 'cargando' | 'sinSesion' | 'lista' | 'error'
  usuario?: Usuario
  roles: Roles
  origen?: OrigenRoles
  error?: string
}

const SIN_ROLES: Roles = { administrador: false, capitalHumano: false }
let actual: Sesion = { estado: 'cargando', roles: SIN_ROLES }
const oyentes = new Set<() => void>()

function fijar(s: Sesion) { actual = s; oyentes.forEach((f) => f()) }
export function sesionActual() { return actual }
export function useSesion() {
  return useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => actual)
}

export const ROLES = {
  administrador: config.roles?.administrador ?? 'Administrador',
  capitalHumano: config.roles?.capitalHumano ?? 'CapitalHumano',
}

function aRoles(nombres: string[]): Roles {
  const n = new Set(nombres.map((x) => x.toLowerCase()))
  return {
    administrador: n.has(ROLES.administrador.toLowerCase()),
    capitalHumano: n.has(ROLES.capitalHumano.toLowerCase()),
  }
}

export async function cargarSesion() {
  try {
    const cuenta = await iniciarMsal()
    if (!cuenta) return fijar({ estado: 'sinSesion', roles: SIN_ROLES })
    const yo = await graph<{ id: string; displayName: string; mail?: string; userPrincipalName: string }>(
      '/me?$select=id,displayName,mail,userPrincipalName')
    const usuario = { id: yo.id, nombre: yo.displayName, correo: (yo.mail ?? yo.userPrincipalName).toLowerCase() }
    usuarioLog(usuario.correo)
    const delPanel = await leerPerfilesPanel(usuario.correo).catch(() => [] as string[])
    const entra = aRoles(rolesDelToken())
    const panel = aRoles(delPanel)
    const roles = { administrador: entra.administrador || panel.administrador, capitalHumano: entra.capitalHumano || panel.capitalHumano }
    fijar({ estado: 'lista', usuario, roles, origen: { entra, panel } })
    log.info('sesion', { roles })
  } catch (e) {
    fijar({ estado: 'error', roles: SIN_ROLES, error: e instanceof Error ? e.message : String(e) })
  }
}

export function permisos(s: Sesion = actual) {
  const { administrador: adm, capitalHumano: ch } = s.roles
  return {
    algunRol: adm || ch,
    verInventario: adm,
    editarInventario: adm,
    darDeBajaActivo: adm,
    catalogos: adm,
    reportes: adm,
    migracion: adm,
    diagnostico: adm,
    perfiles: adm,
    firmas: adm,
  }
}
export type Permiso = keyof ReturnType<typeof permisos>

export function exigir(p: Permiso) {
  if (!permisos()[p]) throw new ErrorPermiso()
}

export function usuarioActual(): Usuario {
  if (!actual.usuario) throw new ErrorPermiso('No hay sesión')
  return actual.usuario
}
