// Diagnóstico y configuración completa del sitio (Administrador), a partir de src/esquema/esquemaListas.js:
//   1. estructura  listas, bibliotecas y columnas (Graph)
//   2. campos      Title con nombre del esquema y único; índices de columnas (SharePoint REST)
//   3. ajustes     versiones, adjuntos, búsqueda, seguridad de elementos (REST)
//   4. vistas      columnas y orden de la vista predeterminada (REST)
//   5. permisos    grupos de SharePoint, herencia rota y permisos por lista (REST)
// Es idempotente: solo cambia lo que no coincide. Nunca modifica las listas existentes (EMPRESAS, PUESTOS, PROYECTOS).
import config from '../config'
import { graph, graphTodo, idSitio, limpiarCacheListas } from './graph'
import { sp, spMerge, literal } from './sharepoint'
import { exigir, usuarioActual } from './sesion'
import { leerPerfiles } from './configuracion'
import { log } from './log'
import { SCOPES_ADMIN_LISTAS, SCOPES_GRAPH, SCOPES_SP_ADMIN } from '../auth/msal'
import { registrarBitacora } from '../repos/bitacoraRepo'
import { LISTAS, EXTERNAS, AJUSTES, configurarExternas, definicionColumna } from '../esquema/esquemaListas.js'

configurarExternas(config.externas ?? {})

export type Paso = 'estructura' | 'campos' | 'ajustes' | 'vistas' | 'permisos'
export const PASOS: { clave: Paso; titulo: string; descripcion: string }[] = [
  { clave: 'estructura', titulo: 'Estructura', descripcion: 'Listas, bibliotecas y columnas' },
  { clave: 'campos', titulo: 'Title e índices', descripcion: 'Nombre del Title, valores únicos e índices' },
  { clave: 'ajustes', titulo: 'Ajustes', descripcion: 'Versiones, adjuntos, búsqueda y seguridad de elementos' },
  { clave: 'vistas', titulo: 'Vistas', descripcion: 'Columnas y orden de la vista predeterminada' },
  { clave: 'permisos', titulo: 'Permisos', descripcion: 'Grupos de SharePoint y permisos únicos por lista' },
]

export type Estado = 'ok' | 'pendiente' | 'cambio' | 'error' | 'na'
export interface Resultado { estado: Estado; detalle: string[] }
export interface EstadoLista { nombre: string; externa: boolean; existe: boolean; pasos: Partial<Record<Paso, Resultado>> }

const GRUPO_ADMIN = () => config.permisos?.grupoAdministradores ?? 'Altas y Activos - Administradores'
const GRUPO_CH = () => config.permisos?.grupoCapitalHumano ?? 'Altas y Activos - Capital Humano'
const lista = (t: string) => `/web/lists/getbytitle('${literal(t)}')`
const ADMIN = SCOPES_SP_ADMIN

// Tipos de permiso (independientes del idioma del sitio)
const ROL = { lector: 2, colaborador: 3, control: 5, editor: 6 } as const

interface CampoSp { InternalName: string; Title: string; Indexed: boolean; EnforceUniqueValues: boolean }
interface ListaSp {
  Id: string; BaseTemplate: number; EnableVersioning: boolean; MajorVersionLimit: number; EnableAttachments: boolean
  NoCrawl: boolean; ReadSecurity: number; WriteSecurity: number; HasUniqueRoleAssignments: boolean
}

const r = (estado: Estado, ...detalle: string[]): Resultado => ({ estado, detalle })
const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

// ───────────── Lectura ─────────────
async function listasDelSitio() {
  return graphTodo<{ id: string; displayName: string }>(`/sites/${await idSitio()}/lists?$select=id,displayName`)
}
const infoLista = (t: string) => sp<ListaSp>(`${lista(t)}?$select=Id,BaseTemplate,EnableVersioning,MajorVersionLimit,EnableAttachments,NoCrawl,ReadSecurity,WriteSecurity,HasUniqueRoleAssignments`)
const camposLista = async (t: string) => (await sp<{ value: CampoSp[] }>(`${lista(t)}/fields?$select=InternalName,Title,Indexed,EnforceUniqueValues`)).value
async function vistaActual(t: string) {
  const v = await sp<{ Id: string; ViewQuery: string }>(`${lista(t)}/defaultview?$select=Id,ViewQuery`)
  const f = await sp<{ Items: string[] }>(`${lista(t)}/defaultview/viewfields`)
  return { id: v.Id, query: v.ViewQuery ?? '', campos: f.Items ?? [] }
}
async function grupoId(nombre: string): Promise<number | null> {
  try { return (await sp<{ Id: number }>(`/web/sitegroups/getbyname('${literal(nombre)}')?$select=Id`)).Id } catch { return null }
}

// ───────────── Qué debería tener cada paso ─────────────
function esperadoCampos(l: (typeof LISTAS)[number], campos: CampoSp[]) {
  const pendientes: { interno: string; cambios: Record<string, unknown>; unico: boolean; texto: string }[] = []
  const por = new Map(campos.map((c) => [c.InternalName.toUpperCase(), c]))
  if (l.titulo) {
    const t = por.get('TITLE')
    if (t && (t.Title !== l.titulo.nombre || (l.titulo.unico && !t.Indexed))) {
      pendientes.push({ interno: 'Title', cambios: { Title: l.titulo.nombre, ...(l.titulo.unico ? { Indexed: true } : {}) }, unico: false, texto: `Title → ${l.titulo.nombre}` })
    }
    if (t && l.titulo.unico && !t.EnforceUniqueValues) pendientes.push({ interno: 'Title', cambios: { EnforceUniqueValues: true }, unico: true, texto: `${l.titulo.nombre} único` })
  }
  for (const c of l.columnas) {
    if (!(c.indexado || c.unico)) continue
    const f = por.get(c.nombre.toUpperCase())
    if (!f) continue // lo crea el paso estructura
    if (!f.Indexed) pendientes.push({ interno: f.InternalName, cambios: { Indexed: true }, unico: false, texto: `índice ${c.nombre}` })
    if (c.unico && !f.EnforceUniqueValues) pendientes.push({ interno: f.InternalName, cambios: { EnforceUniqueValues: true }, unico: true, texto: `${c.nombre} único` })
  }
  return pendientes
}

function esperadoAjustes(nombre: string, info: ListaSp) {
  const a = AJUSTES[nombre]
  const esLista = info.BaseTemplate === 100
  const quiero: Record<string, unknown> = {
    EnableVersioning: a.versiones > 0,
    ...(a.versiones > 0 ? { MajorVersionLimit: a.versiones } : {}),
    NoCrawl: a.ocultarBusqueda,
    ...(esLista ? { EnableAttachments: a.adjuntos } : {}),
    ...(esLista ? { ReadSecurity: a.soloPropios ? 2 : 1, WriteSecurity: a.soloPropios ? 2 : 1 } : {}),
  }
  const cambios = Object.fromEntries(Object.entries(quiero).filter(([k, v]) => (info as unknown as Record<string, unknown>)[k] !== v))
  return cambios
}

function esperadoVista(nombre: string, v: { query: string; campos: string[] }) {
  const quiero = AJUSTES[nombre].vista
  const camposOk = quiero.length === v.campos.length && quiero.every((c, i) => c === v.campos[i])
  const ordenOk = /FieldRef Name="(ID|Modified)" Ascending="FALSE"/.test(v.query)
  return { quiero, camposOk, ordenOk }
}

// ───────────── Revisar (sin cambios) ─────────────
export async function revisar(): Promise<EstadoLista[]> {
  exigir('diagnostico')
  const s = await idSitio()
  const existentes = new Map((await listasDelSitio()).map((l) => [l.displayName, l.id]))
  const [gAdmin, gCh] = await Promise.all([grupoId(GRUPO_ADMIN()), grupoId(GRUPO_CH())])
  const salida: EstadoLista[] = Object.values(EXTERNAS).map((v) => ({
    nombre: v.lista, externa: true, existe: existentes.has(v.lista),
    pasos: { estructura: existentes.has(v.lista) ? r('ok') : r('error', 'No existe. Revisa "externas" en config.js') },
  }))
  for (const l of LISTAS) {
    const id = existentes.get(l.nombre)
    if (!id) {
      salida.push({ nombre: l.nombre, externa: false, existe: false, pasos: { estructura: r('pendiente', 'La lista no existe') } })
      continue
    }
    const e: EstadoLista = { nombre: l.nombre, externa: false, existe: true, pasos: {} }
    try {
      const cols = await graphTodo<{ name: string }>(`/sites/${s}/lists/${id}/columns?$select=name`)
      const nombres = new Set(cols.map((c) => c.name.toUpperCase()))
      const faltan = l.columnas.filter((c) => !nombres.has(c.nombre.toUpperCase())).map((c) => c.nombre)
      e.pasos.estructura = faltan.length ? r('pendiente', `Faltan columnas: ${faltan.join(', ')}`) : r('ok')
      const [info, campos, vista] = await Promise.all([infoLista(l.nombre), camposLista(l.nombre), vistaActual(l.nombre)])
      const pc = esperadoCampos(l, campos)
      e.pasos.campos = pc.length ? r('pendiente', ...pc.map((p) => p.texto)) : r('ok')
      const aj = esperadoAjustes(l.nombre, info)
      e.pasos.ajustes = Object.keys(aj).length ? r('pendiente', ...Object.entries(aj).map(([k, v]) => `${k} → ${v}`)) : r('ok')
      const v = esperadoVista(l.nombre, vista)
      e.pasos.vistas = v.camposOk && v.ordenOk ? r('ok') : r('pendiente', ...(v.camposOk ? [] : ['columnas de la vista']), ...(v.ordenOk ? [] : ['orden más reciente primero']))
      const dp: string[] = []
      if (!info.HasUniqueRoleAssignments) dp.push('hereda permisos del sitio (todos los miembros del sitio la ven)')
      if (!gAdmin) dp.push(`falta el grupo ${GRUPO_ADMIN()}`)
      if (!gCh) dp.push(`falta el grupo ${GRUPO_CH()}`)
      e.pasos.permisos = dp.length ? r('pendiente', ...dp) : r('ok')
    } catch (err) {
      e.pasos.campos ??= r('error', mensaje(err))
    }
    salida.push(e)
  }
  return salida
}

// ───────────── Configurar ─────────────
export type Progreso = (texto: string) => void

async function pasoEstructura(progreso: Progreso, errores: string[]) {
  const s = await idSitio()
  const ids = new Map<string, string>()
  const existentes = new Map((await listasDelSitio()).map((l) => [l.displayName, l.id]))
  for (const [k, v] of Object.entries(EXTERNAS)) {
    const id = existentes.get(v.lista)
    if (!id) throw new Error(`No existe la lista ${v.lista} (${k}). Revisa config.externas`)
    ids.set(k, id)
  }
  const admin = { scopes: [...SCOPES_GRAPH, ...SCOPES_ADMIN_LISTAS] }
  for (const l of LISTAS) {
    let id = existentes.get(l.nombre)
    if (!id) {
      progreso(`Creando ${l.nombre}…`)
      id = (await graph<{ id: string }>(`/sites/${s}/lists`, {
        method: 'POST', ...admin,
        body: { displayName: l.nombre, description: l.descripcion, list: { template: l.plantilla === 'biblioteca' ? 'documentLibrary' : 'genericList' } },
      })).id
    }
    ids.set(l.nombre, id)
  }
  for (const l of LISTAS) {
    const id = ids.get(l.nombre)!
    const cols = await graphTodo<{ name: string }>(`/sites/${s}/lists/${id}/columns?$select=name`)
    const nombres = new Set(cols.map((c) => c.name.toUpperCase()))
    for (const c of l.columnas) {
      if (nombres.has(c.nombre.toUpperCase())) continue
      progreso(`${l.nombre}: columna ${c.nombre}`)
      try { await graph(`/sites/${s}/lists/${id}/columns`, { method: 'POST', body: definicionColumna(c, ids), ...admin }) }
      catch (e) { errores.push(`${l.nombre}.${c.nombre}: ${mensaje(e)}`) }
    }
  }
  limpiarCacheListas()
}

async function pasoCampos(progreso: Progreso, errores: string[]) {
  for (const l of LISTAS) {
    const pendientes = esperadoCampos(l, await camposLista(l.nombre))
    // Primero nombres e índices; después la unicidad (requiere índice).
    for (const p of [...pendientes.filter((x) => !x.unico), ...pendientes.filter((x) => x.unico)]) {
      progreso(`${l.nombre}: ${p.texto}`)
      try {
        await spMerge(`${lista(l.nombre)}/fields/getbyinternalnameortitle('${literal(p.interno)}')`, p.cambios, ADMIN)
      } catch (e) {
        const m = mensaje(e)
        errores.push(`${l.nombre}: ${p.texto}: ${p.unico ? `${m} (¿hay valores repetidos o vacíos?)` : m}`)
      }
    }
  }
}

async function pasoAjustes(progreso: Progreso, errores: string[]) {
  for (const l of LISTAS) {
    const cambios = esperadoAjustes(l.nombre, await infoLista(l.nombre))
    if (!Object.keys(cambios).length) continue
    progreso(`${l.nombre}: ajustes`)
    try { await spMerge(lista(l.nombre), cambios, ADMIN) }
    catch (e) {
      // Algunos tenants no permiten ReadSecurity por REST: se reintenta sin ella y se avisa.
      const { ReadSecurity, WriteSecurity, ...resto } = cambios
      if (ReadSecurity === undefined && WriteSecurity === undefined) { errores.push(`${l.nombre}: ajustes: ${mensaje(e)}`); continue }
      try {
        if (Object.keys(resto).length) await spMerge(lista(l.nombre), resto, ADMIN)
        errores.push(`${l.nombre}: no se pudo aplicar "ver y editar solo sus elementos" (Configuración avanzada de la lista, ajustarlo a mano)`)
      } catch (e2) { errores.push(`${l.nombre}: ajustes: ${mensaje(e2)}`) }
    }
  }
}

async function pasoVistas(progreso: Progreso, errores: string[]) {
  for (const l of LISTAS) {
    try {
      const v = await vistaActual(l.nombre)
      const { quiero, camposOk, ordenOk } = esperadoVista(l.nombre, v)
      if (camposOk && ordenOk) continue
      progreso(`${l.nombre}: vista`)
      const base = `${lista(l.nombre)}/views('${v.id}')`
      if (!camposOk) {
        await sp(`${base}/viewfields/removeallviewfields`, { method: 'POST', scopes: ADMIN })
        for (const c of quiero) await sp(`${base}/viewfields/addviewfield('${c}')`, { method: 'POST', scopes: ADMIN })
      }
      if (!ordenOk) {
        const campoOrden = l.plantilla === 'biblioteca' ? 'Modified' : 'ID'
        await spMerge(base, { ViewQuery: `<OrderBy><FieldRef Name="${campoOrden}" Ascending="FALSE" /></OrderBy>` }, ADMIN)
      }
    } catch (e) { errores.push(`${l.nombre}: vista: ${mensaje(e)}`) }
  }
}

async function asegurarGrupo(nombre: string, descripcion: string): Promise<number> {
  const id = await grupoId(nombre)
  if (id) return id
  return (await sp<{ Id: number }>('/web/sitegroups', { method: 'POST', body: { Title: nombre, Description: descripcion }, scopes: ADMIN })).Id
}

async function rolId(tipo: number): Promise<number> {
  return (await sp<{ Id: number }>(`/web/roledefinitions/getbytype(${tipo})?$select=Id`)).Id
}

const login = (correo: string) => `i:0#.f|membership|${correo}`

/** Agrega o quita a una persona de los grupos según sus perfiles. Lo usa Perfiles. */
export async function sincronizarPersona(correo: string, perfiles: { administrador: boolean; capitalHumano: boolean }): Promise<string[]> {
  const avisos: string[] = []
  for (const [nombre, esta] of [[GRUPO_ADMIN(), perfiles.administrador], [GRUPO_CH(), perfiles.capitalHumano]] as const) {
    const id = await grupoId(nombre)
    if (!id) { avisos.push(`No existe el grupo ${nombre}: ejecuta Diagnóstico → Configurar sitio (permisos)`); continue }
    try {
      if (esta) await sp(`/web/sitegroups(${id})/users`, { method: 'POST', body: { LoginName: login(correo) }, scopes: ADMIN })
      else await sp(`/web/sitegroups(${id})/users/removebyloginname(@v)?@v='${encodeURIComponent(literal(login(correo)))}'`, { method: 'POST', scopes: ADMIN })
    } catch (e) {
      if (!esta && /not found|no se encuentra|404/i.test(mensaje(e))) continue
      avisos.push(`${nombre}: ${mensaje(e)}`)
    }
  }
  return avisos
}

async function pasoPermisos(progreso: Progreso, errores: string[]) {
  // Quien ejecuta debe ser propietario del sitio, porque al romper la herencia solo quedan propietarios y grupos.
  const yo = await sp<{ Id: number; IsSiteAdmin: boolean }>('/web/currentuser?$select=Id,IsSiteAdmin')
  const propietarios = await sp<{ Id: number }>('/web/associatedownergroup?$select=Id')
  const miembros = await sp<{ value: { Id: number }[] }>(`/web/sitegroups(${propietarios.Id})/users?$select=Id`)
  if (!yo.IsSiteAdmin && !miembros.value.some((u) => u.Id === yo.Id)) {
    throw new Error('Para configurar permisos debes ser propietario del sitio Sistemas o administrador de la colección de sitios.')
  }
  progreso('Grupos de SharePoint…')
  const gAdmin = await asegurarGrupo(GRUPO_ADMIN(), 'Administradores de la app Altas y Activos. Lo mantiene la pantalla Perfiles.')
  const gCh = await asegurarGrupo(GRUPO_CH(), 'Capital Humano en la app Altas y Activos. Lo mantiene la pantalla Perfiles.')
  // Los administradores son dueños de ambos grupos: así pueden mantener la membresía desde Perfiles.
  for (const g of [gAdmin, gCh]) {
    try { await sp(`/web/sitegroups(${g})/SetUserAsOwner(${gAdmin})`, { method: 'POST', scopes: ADMIN }) }
    catch (e) { errores.push(`Propietario del grupo ${g}: ${mensaje(e)}`) }
  }
  const [lector, colaborador, control] = await Promise.all([rolId(ROL.lector), rolId(ROL.colaborador), rolId(ROL.control)])
  let editor: number
  try { editor = await rolId(ROL.editor) } catch {
    editor = colaborador
    errores.push('El sitio no tiene el nivel "Editar": los administradores quedan con Colaborar y no verán los registros de BITACORA de otros.')
  }

  for (const l of LISTAS) {
    progreso(`${l.nombre}: permisos`)
    const base = lista(l.nombre)
    try {
      const info = await infoLista(l.nombre)
      if (!info.HasUniqueRoleAssignments) {
        await sp(`${base}/breakroleinheritance(copyRoleAssignments=false,clearSubscopes=true)`, { method: 'POST', scopes: ADMIN })
      }
      const asignar = (principal: number, rol: number) =>
        sp(`${base}/roleassignments/addroleassignment(principalid=${principal},roledefid=${rol})`, { method: 'POST', scopes: ADMIN })
      const quitar = (principal: number, rol: number) =>
        sp(`${base}/roleassignments/removeroleassignment(principalid=${principal},roledefid=${rol})`, { method: 'POST', scopes: ADMIN }).catch(() => undefined)
      await asignar(propietarios.Id, control)
      await asignar(gAdmin, editor)
      const ch = AJUSTES[l.nombre].ch
      if (ch === 'colaborar') { await quitar(gCh, lector); await asignar(gCh, colaborador) }
      else if (ch === 'leer') { await quitar(gCh, colaborador); await asignar(gCh, lector) }
      else { await quitar(gCh, colaborador); await quitar(gCh, lector) }
      // Aviso si quedó alguien más con acceso (p. ej. permisos dados a mano antes)
      const asignaciones = await sp<{ value: { PrincipalId: number; Member?: { Title?: string } }[] }>(`${base}/roleassignments?$expand=Member&$select=PrincipalId,Member/Title`, { scopes: ADMIN })
      const otros = asignaciones.value.filter((a) => ![propietarios.Id, gAdmin, gCh].includes(a.PrincipalId))
      if (otros.length) errores.push(`${l.nombre}: también tienen acceso ${otros.map((o) => o.Member?.Title ?? o.PrincipalId).join(', ')} (revísalo en Permisos de la lista)`)
    } catch (e) { errores.push(`${l.nombre}: permisos: ${mensaje(e)}`) }
  }

  // Membresía inicial: quienes están en Perfiles, más quien ejecuta.
  progreso('Miembros de los grupos…')
  const perfiles = await leerPerfiles().catch(() => [])
  const adm = (config.roles?.administrador ?? 'Administrador').toLowerCase()
  const ch = (config.roles?.capitalHumano ?? 'CapitalHumano').toLowerCase()
  const personas = new Map<string, { administrador: boolean; capitalHumano: boolean }>()
  personas.set(usuarioActual().correo, { administrador: true, capitalHumano: false })
  for (const p of perfiles) {
    const roles = p.perfiles.map((x) => x.toLowerCase())
    const previo = personas.get(p.correo.toLowerCase())
    personas.set(p.correo.toLowerCase(), {
      administrador: roles.includes(adm) || !!previo?.administrador, capitalHumano: roles.includes(ch),
    })
  }
  for (const [correo, roles] of personas) {
    for (const [nombre, id, esta] of [[GRUPO_ADMIN(), gAdmin, roles.administrador], [GRUPO_CH(), gCh, roles.capitalHumano]] as const) {
      if (!esta) continue
      try { await sp(`/web/sitegroups(${id})/users`, { method: 'POST', body: { LoginName: login(correo) }, scopes: ADMIN }) }
      catch (e) { errores.push(`${nombre}: no se pudo agregar a ${correo}: ${mensaje(e)}`) }
    }
  }
}

/** Ejecuta los pasos elegidos. Devuelve los errores y avisos (vacío = todo bien). */
export async function configurar(pasos: Paso[], progreso: Progreso): Promise<string[]> {
  exigir('diagnostico')
  const errores: string[] = []
  const ejecutar: Record<Paso, (p: Progreso, e: string[]) => Promise<void>> = {
    estructura: pasoEstructura, campos: pasoCampos, ajustes: pasoAjustes, vistas: pasoVistas, permisos: pasoPermisos,
  }
  for (const p of PASOS.map((x) => x.clave).filter((x) => pasos.includes(x))) {
    progreso(`${PASOS.find((x) => x.clave === p)!.titulo}…`)
    try { await ejecutar[p](progreso, errores) }
    catch (e) { errores.push(`${PASOS.find((x) => x.clave === p)!.titulo}: ${mensaje(e)}`); if (p === 'estructura') break }
  }
  await registrarBitacora('CONFIG', 'SITIO', 'CONFIGURAR', usuarioActual().correo, { pasos, errores })
  log.info('diagnostico.configurar', { pasos, errores: errores.length })
  return errores
}
