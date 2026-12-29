// Personas: usuarios del sitio (columnas Persona) y búsqueda en el tenant.
import { sp } from '../services/sharepoint'
import { graph } from '../services/graph'
import type { PersonaRef } from './modelos'

interface UsuarioSitio { Id: number; Title: string; Email: string; LoginName: string }
let cache: Promise<Map<number, PersonaRef>> | null = null

function aPersona(u: UsuarioSitio): PersonaRef {
  const correo = (u.Email || u.LoginName.split('|').pop() || '').toLowerCase()
  return { id: u.Id, nombre: u.Title, correo }
}

export function usuariosSitio(): Promise<Map<number, PersonaRef>> {
  cache ??= sp<{ value: UsuarioSitio[] }>('/web/siteusers?$select=Id,Title,Email,LoginName&$top=5000')
    .then((r) => new Map(r.value.map((u) => [u.Id, aPersona(u)])))
    .catch((e) => { cache = null; throw e })
  return cache
}

export async function persona(id: number | null | undefined): Promise<PersonaRef | null> {
  if (id == null) return null
  const m = await usuariosSitio()
  return m.get(id) ?? { id, nombre: `Usuario ${id}`, correo: '' }
}

/** Asegura que el usuario exista en el sitio y devuelve su Id para escribir columnas Persona. */
export async function asegurarUsuario(correo: string): Promise<PersonaRef> {
  const u = await sp<UsuarioSitio>('/web/ensureuser', { method: 'POST', body: { logonName: `i:0#.f|membership|${correo}` } })
  const p = aPersona(u)
  ;(await usuariosSitio()).set(p.id, p)
  return p
}

export interface UsuarioTenant { nombre: string; correo: string; puesto: string }

export async function buscarEnTenant(texto: string): Promise<UsuarioTenant[]> {
  const t = texto.replace(/"/g, '').trim()
  if (t.length < 2) return []
  const r = await graph<{ value: { displayName: string; mail?: string; userPrincipalName: string; jobTitle?: string }[] }>(
    `/users?$search="displayName:${t}" OR "mail:${t}"&$select=displayName,mail,userPrincipalName,jobTitle&$top=15&$orderby=displayName`,
    { headers: { ConsistencyLevel: 'eventual' } })
  return r.value.map((u) => ({ nombre: u.displayName, correo: (u.mail ?? u.userPrincipalName).toLowerCase(), puesto: u.jobTitle ?? '' }))
}
