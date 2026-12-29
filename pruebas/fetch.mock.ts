// Emulador mínimo de Graph y SharePoint REST en memoria, para probar la app sin tenant.
import { LISTAS } from '../src/esquema/esquemaListas.js'

type Campos = Record<string, unknown>
interface Item { id: number; fields: Campos; createdDateTime: string; lastModifiedDateTime: string; adjuntos?: string[] }
interface Col { name: string; displayName: string; enforceUniqueValues?: boolean; indexed?: boolean }
interface Lista {
  nombre: string; columnas: Col[]; items: Item[]; sig: number
  props: Record<string, unknown>; vista: { campos: string[]; query: string }; permisos: { principal: number; rol: number }[]
}

const ahora = () => new Date().toISOString()
const listas = new Map<string, Lista>()
function lista(nombre: string, columnas: [string, string][] = [], items: Campos[] = []) {
  const biblioteca = LISTAS.find((x: { nombre: string; plantilla?: string }) => x.nombre === nombre)?.plantilla === 'biblioteca'
  const l: Lista = {
    nombre, columnas: [{ name: 'Title', displayName: 'Title' }, ...columnas.map(([name, displayName]) => ({ name, displayName }))], items: [], sig: 1,
    props: { Id: `id-${nombre}`, BaseTemplate: biblioteca ? 101 : 100, EnableVersioning: true, MajorVersionLimit: 500, EnableAttachments: !biblioteca, NoCrawl: false, ReadSecurity: 1, WriteSecurity: 1, HasUniqueRoleAssignments: false },
    vista: { campos: biblioteca ? ['DocIcon', 'LinkFilename', 'Modified', 'Editor'] : ['LinkTitle'], query: '' }, permisos: [],
  }
  for (const f of items) l.items.push({ id: l.sig++, fields: { ...f }, createdDateTime: (f.__creado as string) ?? '2024-10-10T17:00:00Z', lastModifiedDateTime: (f.__mod as string) ?? '2025-01-15T17:00:00Z', adjuntos: f.__adj as string[] })
  listas.set(nombre, l)
}

// Usuarios del sitio
const usuarios = [
  [7, 'GUSTAVO MUNGUIA', 'gustavo.munguia@grupomafa.com'], [11, 'ADRIAN CASTANEDA MOYA', 'adrian.castaneda@grupomafa.com'],
  [12, 'ERIKA ELIZABETH GOMEZ', 'erika.gomez@grupomafa.com'], [13, 'ALBERTO LINARES', 'alberto.linares@grupomafa.com'],
  [14, 'ITZIHUARY OLVERA PAZ', 'itzihuary.olvera@grupomafa.com'], [15, 'JUAN CARLOS PEREZ', 'juan.perez@grupomafa.com'],
].map(([Id, Title, Email]) => ({ Id: Id as number, Title: Title as string, Email: Email as string, LoginName: `i:0#.f|membership|${Email}` }))

// Listas existentes
lista('EMPRESAS', [], [{ Title: 'MMFS' }, { Title: 'GPMA' }, { Title: 'MAFA CONSTRUCCIONES' }])
lista('PUESTOS', [], [{ Title: 'AUXILIAR DE MOVILIDAD CORPORATIVA' }, { Title: 'SUPERVISOR DE SEGURIDAD E HIGIENE' }])
lista('PROYECTOS', [['field_0', 'SEGMENTO']], [{ Title: 'SIS', field_0: 15 }])
// Listas nuevas vacías (según el esquema)
for (const l of LISTAS) {
  lista(l.nombre, l.columnas.map((c: { nombre: string }) => [c.nombre, c.nombre] as [string, string]))
  const t = listas.get(l.nombre)!.columnas[0]
  // ACTIVOS queda con Title sin ajustar y NUMERO_SERIE sin índice, para probar "Title e índices"
  if (t && l.titulo && l.nombre !== 'ACTIVOS') { t.displayName = l.titulo.nombre; t.enforceUniqueValues = !!l.titulo.unico; t.indexed = !!l.titulo.unico }
  for (const c of listas.get(l.nombre)!.columnas) {
    const def = l.columnas.find((x: { nombre: string }) => x.nombre === c.name) as { indexado?: boolean; unico?: boolean } | undefined
    if (def && (def.indexado || def.unico) && c.name !== 'NUMERO_SERIE') c.indexed = true
  }
}
// Quitar una columna para ver el diagnóstico "Incompleta"
listas.get('BITACORA')!.columnas = listas.get('BITACORA')!.columnas.filter((c) => c.name !== 'ORIGEN')

// Listas anteriores
lista('CATALOGO_DE_ACTIVOS', [
  ['TIPO', 'TIPO'], ['NOMBRE', 'NOMBRE'], ['MODELO', 'MODELO'], ['ESTATUS', 'ESTATUS'], ['SERIE', 'SERIE'],
  ['MAC_x005f_ADDRESS', 'MAC_ADDRESS'], ['RAM', 'RAM'], ['DISCO_x0020_DURO', 'DISCO DURO'], ['GPU', 'GPU'], ['SO', 'SO'],
  ['PROCESADOR', 'PROCESADOR'], ['NUMERO', 'NUMERO'], ['IMEI', 'IMEI'], ['IMEI2', 'IMEI2'], ['PRECIO', 'PRECIO'],
  ['FECHA_x005f_COMPRA', 'FECHA_COMPRA'], ['EMPRESA', 'EMPRESA'], ['COMENTARIOS', 'COMENTARIOS'],
], [
  { TIPO: 'COMPUTADORA', NOMBRE: 'DELL', MODELO: 'Inspiron 3505', ESTATUS: 'ASIGNADO', SERIE: '5T450H3', RAM: '8 GB', DISCO_x0020_DURO: 'SSD 256 GB', GPU: 'AMD Radeon(TM) Vega 8 Graphics', SO: 'Windows 11 Home Single Language', PROCESADOR: 'AMD Ryzen(TM) 5 3450U', PRECIO: 13999, EMPRESA: 'NA' },
  { TIPO: 'COMPUTADORA', NOMBRE: 'HP', MODELO: 'ProBook 450 G8', ESTATUS: 'DISPONIBLE', SERIE: '5CD1234XYZ', RAM: '16 GB', DISCO_x0020_DURO: 'SSD 512 GB', SO: 'Windows 11 Pro', PROCESADOR: 'Intel Core i5-1135G7', PRECIO: 18500, EMPRESA: 'MMFS', FECHA_x005f_COMPRA: '2025-02-03T18:00:00Z' },
  { TIPO: 'CELULAR', NOMBRE: 'Samsung', MODELO: 'Galaxy A15', ESTATUS: 'ASIGNADO', SERIE: 'R58W12345', NUMERO: '442 123 4567', IMEI: '356789012345678', PRECIO: 3999, EMPRESA: 'GPMA' },
  { TIPO: 'MODEM', NOMBRE: 'Huawei', MODELO: 'B311', ESTATUS: 'DISPONIBLE', SERIE: 'HW998877', EMPRESA: 'MMFS' },
  { TIPO: 'ANTENA SATELITAL', NOMBRE: 'Starlink', MODELO: 'Standard', ESTATUS: 'ASIGNADO', SERIE: '', EMPRESA: 'GPMA' },
  { TIPO: 'IMPRESORA', NOMBRE: 'Epson', MODELO: 'L3250', ESTATUS: 'EN REPARACION', SERIE: 'X5JK001122', EMPRESA: 'MMFS' },
  { TIPO: 'COMPUTADORA', NOMBRE: 'Lenovo', MODELO: 'V15', ESTATUS: 'ASIGNADO', SERIE: '5CD1234XYZ', EMPRESA: 'MMFS' },
])
lista('MOVIMIENTO_DE_ACTIVOS', [
  ['TIPO', 'TIPO'], ['NOMBRE', 'NOMBRE'], ['PIN', 'PIN'], ['NO_x005f_SERIE', 'NO_SERIE'], ['ESTATUS', 'ESTATUS'],
  ['PUESTO', 'PUESTO'], ['INDICIO', 'INDICIO'], ['Comentarios', 'Comentarios'], ['FECHA_x005f_ENTREGA', 'FECHA_ENTREGA'],
], [
  { TIPO: 'COMPUTADORA', NOMBRELookupId: '12', NO_x005f_SERIE: '5T450H3', ESTATUS: 'HISTORICO', FECHA_x005f_ENTREGA: '2024-10-14T18:00:00Z', Attachments: true, __adj: ['carta_erika.pdf'], __mod: '2025-03-01T17:00:00Z' },
  { TIPO: 'COMPUTADORA', NOMBRELookupId: '11', PIN: '1234', NO_x005f_SERIE: '5T450H3', ESTATUS: 'EN USO', PUESTO: 'AUXILIAR DE MOVILIDAD CORPORATIVA', INDICIO: 'GPMA', Comentarios: 'FALTA RESPONSIVA', FECHA_x005f_ENTREGA: '2025-03-05T18:00:00Z', Attachments: false },
  { TIPO: 'CELULAR', NOMBRELookupId: '13', PIN: '0000', NO_x005f_SERIE: 'R58W12345', ESTATUS: 'EN USO', FECHA_x005f_ENTREGA: '2025-06-01T18:00:00Z', Attachments: true, __adj: ['responsiva_celular.pdf'] },
  { TIPO: 'COMPUTADORA', NOMBRELookupId: '14', NO_x005f_SERIE: 'NOEXISTE01', ESTATUS: 'EN USO', Attachments: false },
])

const archivos = new Map<string, { nombre: string; tam: number; blob: Blob }>()
const grupos = new Map<number, { Id: number; Title: string; owner?: number; miembros: Set<string> }>([[3, { Id: 3, Title: 'Propietarios de Sistemas', miembros: new Set(['i:0#.f|membership|gustavo.munguia@grupomafa.com']) }]])
let sigGrupo = 10
let sigArchivo = 1

function json(cuerpo: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
}
const error = (status: number, message: string) => json({ error: { message } }, status)
const L = (k: string) => listas.get(decodeURIComponent(k))

async function graph(url: URL, init: RequestInit): Promise<Response> {
  const p = decodeURIComponent(url.pathname.replace('/v1.0', ''))
  const metodo = init.method ?? 'GET'
  const cuerpo = typeof init.body === 'string' ? JSON.parse(init.body) : init.body
  let m: RegExpMatchArray | null
  if (p === '/me') return json({ id: 'u7', displayName: 'GUSTAVO MUNGUIA', mail: 'gustavo.munguia@grupomafa.com', userPrincipalName: 'gustavo.munguia@grupomafa.com' })
  if (p.startsWith('/sites/grupomafa.sharepoint.com:')) return json({ id: 'sitio', webUrl: 'https://grupomafa.sharepoint.com/sites/Sistemas' })
  if (p === '/users') {
    const q = (url.searchParams.get('$search') ?? '').match(/displayName:([^"]+)/)?.[1]?.toLowerCase() ?? ''
    return json({ value: usuarios.filter((u) => u.Title.toLowerCase().includes(q) || u.Email.includes(q)).map((u) => ({ displayName: u.Title, mail: u.Email, userPrincipalName: u.Email, jobTitle: 'PUESTO' })) })
  }
  if (p === '/subscribedSkus') return json({ value: [
    { skuId: '3b555118-da6a-4418-894f-7df1e2096870', skuPartNumber: 'O365_BUSINESS_ESSENTIALS', consumedUnits: 118, prepaidUnits: { enabled: 120 } },
    { skuId: 'f245ecc8-75af-4f8e-b61f-27d8114de5f3', skuPartNumber: 'O365_BUSINESS_PREMIUM', consumedUnits: 40, prepaidUnits: { enabled: 40 } },
  ] })
  if (p === '/sites/sitio/lists' && metodo === 'GET') return json({ value: [...listas.values()].map((l) => ({ id: l.nombre, displayName: l.nombre })) })
  if (p === '/sites/sitio/lists' && metodo === 'POST') { lista(cuerpo.displayName); return json({ id: cuerpo.displayName }) }
  if ((m = p.match(/^\/sites\/sitio\/lists\/([^/]+)$/))) return L(m[1]) ? json({ id: m[1] }) : error(404, 'List not found')
  if ((m = p.match(/^\/sites\/sitio\/lists\/([^/]+)\/drive$/))) return json({ id: `drive-${m[1]}` })
  if ((m = p.match(/^\/sites\/sitio\/lists\/([^/]+)\/columns$/))) {
    const l = L(m[1])!
    if (metodo === 'POST') { l.columnas.push({ name: cuerpo.name, displayName: cuerpo.displayName }); return json({ id: cuerpo.name }) }
    return json({ value: l.columnas.map((c) => ({ id: c.name, ...c })) })
  }
  if ((m = p.match(/^\/sites\/sitio\/lists\/([^/]+)\/columns\/([^/]+)$/))) return json({})
  if ((m = p.match(/^\/sites\/sitio\/lists\/([^/]+)\/items$/))) {
    const l = L(m[1]); if (!l) return error(404, 'List not found')
    if (metodo === 'POST') {
      const it: Item = { id: l.sig++, fields: { ...cuerpo.fields }, createdDateTime: ahora(), lastModifiedDateTime: ahora() }
      l.items.push(it); return json({ ...it, id: String(it.id), fields: { ...it.fields, id: String(it.id) } }, 201)
    }
    if (url.searchParams.get('$filter')) return error(400, 'Field not indexed (emulado: usa respaldo)')
    return json({ value: l.items.map((i) => ({ ...i, id: String(i.id), fields: { ...i.fields, Attachments: i.fields.Attachments ?? false } })) })
  }
  if ((m = p.match(/^\/sites\/sitio\/lists\/([^/]+)\/items\/(\d+)(\/fields)?$/))) {
    const l = L(m[1])!; const it = l.items.find((i) => i.id === Number(m![2]))
    if (!it) return error(404, 'Item not found')
    if (metodo === 'PATCH') { Object.assign(it.fields, cuerpo); it.lastModifiedDateTime = ahora(); return json(it.fields) }
    if (metodo === 'DELETE') { l.items = l.items.filter((i) => i !== it); return json(null, 204) }
    return json({ ...it, id: String(it.id) })
  }
  if ((m = p.match(/^\/drives\/([^/]+)\/root:\/(.+):\/content$/)) && metodo === 'GET') {
    const a = [...archivos.values()].find((x) => x.nombre === `${m![1]}:${m![2]}`)
    return a ? new Response(a.blob, { status: 200, headers: { 'Content-Type': 'application/octet-stream' } }) : error(404, 'itemNotFound')
  }
  if ((m = p.match(/^\/drives\/([^/]+)\/root:\/(.+):\/children$/))) {
    const pref = `${m[1]}:${m[2]}/`
    const nombres = new Set([...archivos.values()].map((a) => a.nombre).filter((n) => n.startsWith(pref)).map((n) => n.slice(pref.length).split('/')))
    const hijos = new Map<string, boolean>()
    for (const partes of nombres) hijos.set(partes[0], partes.length > 1 || !!hijos.get(partes[0]))
    if (!hijos.size) return error(404, 'itemNotFound')
    return json({ value: [...hijos].map(([name, carpeta]) => ({ id: name, name, ...(carpeta ? { folder: {} } : {}) })) })
  }
  if ((m = p.match(/^\/drives\/([^/]+)\/root:\/(.+)$/)) && metodo === 'DELETE') {
    for (const [k, a] of archivos) if (a.nombre.startsWith(`${m[1]}:${m[2]}/`)) archivos.delete(k)
    return json(null, 204)
  }
  if ((m = p.match(/^\/drives\/([^/]+)\/root:\/(.+):\/content$/))) {
    const id = `arch${sigArchivo++}`
    for (const [k, a] of archivos) if (a.nombre === `${m[1]}:${m[2]}`) archivos.delete(k)
    archivos.set(id, { nombre: `${m[1]}:${m[2]}`, tam: (init.body as Blob).size, blob: init.body as Blob })
    return json({ id, name: m[2].split('/').pop(), webUrl: `https://grupomafa.sharepoint.com/sites/Sistemas/EXPEDIENTES/${m[2]}` }, 201)
  }
  if (p.match(/^\/drives\/[^/]+\/items\/[^/]+\/listItem\/fields$/)) return json({})
  return error(501, `No emulado: ${metodo} ${p}`)
}

async function sharepoint(url: URL, init: RequestInit): Promise<Response> {
  const p = decodeURIComponent(url.pathname.replace('/sites/Sistemas/_api', ''))
  const cuerpo = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
  let m: RegExpMatchArray | null
  if (p === '/web/siteusers') return json({ value: usuarios })
  if (p === '/web/ensureuser') {
    const correo = String(cuerpo.logonName).split('|').pop()!
    let u = usuarios.find((x) => x.Email === correo)
    if (!u) { u = { Id: 100 + usuarios.length, Title: correo.split('@')[0].toUpperCase(), Email: correo, LoginName: cuerpo.logonName }; usuarios.push(u) }
    return json(u)
  }
  if ((m = p.match(/^\/web\/lists\/getbytitle\('(.+)'\)\/items\((\d+)\)\/validateUpdateListItem$/))) {
    const it = L(m[1])!.items.find((i) => i.id === Number(m![2]))!
    for (const f of cuerpo.formValues) {
      if (f.FieldValue === '') { delete it.fields[`${f.FieldName}LookupId`]; delete it.fields[f.FieldName] }
      else { const [Url, Description] = String(f.FieldValue).split(', '); it.fields[f.FieldName] = { Url, Description } }
    }
    return json({ value: cuerpo.formValues.map((f: { FieldName: string }) => ({ FieldName: f.FieldName, HasException: false })) })
  }
  if ((m = p.match(/^\/web\/lists\/getbytitle\('(.+)'\)\/items\((\d+)\)\/AttachmentFiles$/))) {
    const it = L(m[1])!.items.find((i) => i.id === Number(m![2]))!
    return json({ value: (it.adjuntos ?? []).map((n) => ({ FileName: n, ServerRelativeUrl: `/sites/Sistemas/Lists/${m![1]}/Attachments/${it.id}/${n}` })) })
  }
  const metodo = (init.headers as Record<string, string> | undefined)?.['X-HTTP-Method'] ?? init.method ?? 'GET'
  if (p === '/web/currentuser') return json({ Id: 7, IsSiteAdmin: false })
  if (p === '/web/associatedownergroup') return json({ Id: 3 })
  if ((m = p.match(/^\/web\/roledefinitions\/getbytype\((\d+)\)$/))) return json({ Id: 1073741820 + Number(m[1]) })
  if ((m = p.match(/^\/web\/sitegroups\/getbyname\('(.+)'\)$/))) {
    const g = [...grupos.values()].find((x) => x.Title === m![1]); return g ? json({ Id: g.Id }) : json({ 'odata.error': { message: { value: 'Group cannot be found.' } } }, 404)
  }
  if (p === '/web/sitegroups') { const g = { Id: sigGrupo++, Title: cuerpo.Title, miembros: new Set<string>() }; grupos.set(g.Id, g); return json({ Id: g.Id }) }
  if ((m = p.match(/^\/web\/sitegroups\((\d+)\)\/SetUserAsOwner\((\d+)\)$/))) { grupos.get(Number(m[1]))!.owner = Number(m[2]); return json(null, 204) }
  if ((m = p.match(/^\/web\/sitegroups\((\d+)\)\/users$/))) {
    const g = grupos.get(Number(m[1]))!
    if (init.method === 'POST') { g.miembros.add(cuerpo.LoginName); return json({ Id: 1 }) }
    return json({ value: [...g.miembros].map((l) => ({ Id: usuarios.find((u) => u.LoginName === l)?.Id ?? 0 })) })
  }
  if ((m = p.match(/^\/web\/sitegroups\((\d+)\)\/users\/removebyloginname\(@v\)$/))) {
    grupos.get(Number(m[1]))!.miembros.delete(decodeURIComponent(url.searchParams.get('@v') ?? '').replace(/^'|'$/g, '')); return json(null, 204)
  }
  if ((m = p.match(/^\/web\/lists\/getbytitle\('([^']+)'\)(.*)$/))) {
    const l = L(m[1]); const resto = m[2]
    if (!l) return json({ 'odata.error': { message: { value: 'List does not exist' } } }, 404)
    if (resto === '') {
      if (metodo === 'MERGE') { Object.assign(l.props, cuerpo); return json(null, 204) }
      return json(l.props)
    }
    if (resto === '/fields') return json({ value: l.columnas.map((c) => ({ InternalName: c.name, Title: c.displayName, Indexed: !!c.indexed, EnforceUniqueValues: !!c.enforceUniqueValues })) })
    let f: RegExpMatchArray | null
    if ((f = resto.match(/^\/fields\/getbyinternalnameortitle\('(.+)'\)$/))) {
      const c = l.columnas.find((x) => x.name === f![1])!
      if (cuerpo.EnforceUniqueValues && !c.indexed && !cuerpo.Indexed) return json({ 'odata.error': { message: { value: 'Must be indexed' } } }, 400)
      if (cuerpo.Title) c.displayName = cuerpo.Title
      if (cuerpo.Indexed !== undefined) c.indexed = cuerpo.Indexed
      if (cuerpo.EnforceUniqueValues !== undefined) c.enforceUniqueValues = cuerpo.EnforceUniqueValues
      return json(null, 204)
    }
    if (resto === '/defaultview') return json({ Id: `v-${l.nombre}`, ViewQuery: l.vista.query })
    if (resto === '/defaultview/viewfields') return json({ Items: l.vista.campos })
    if (resto.endsWith('/viewfields/removeallviewfields')) { l.vista.campos = []; return json(null, 204) }
    if ((f = resto.match(/\/viewfields\/addviewfield\('(.+)'\)$/))) { l.vista.campos.push(f[1]); return json(null, 204) }
    if (/^\/views\('.+'\)$/.test(resto) && metodo === 'MERGE') { l.vista.query = cuerpo.ViewQuery; return json(null, 204) }
    if (resto.startsWith('/breakroleinheritance')) { l.props.HasUniqueRoleAssignments = true; l.permisos = []; return json(null, 204) }
    if ((f = resto.match(/\/roleassignments\/addroleassignment\(principalid=(\d+),roledefid=(\d+)\)/))) {
      if (!l.permisos.some((x) => x.principal === Number(f![1]) && x.rol === Number(f![2]))) l.permisos.push({ principal: Number(f[1]), rol: Number(f[2]) }); return json(null, 204)
    }
    if ((f = resto.match(/\/roleassignments\/removeroleassignment\(principalid=(\d+),roledefid=(\d+)\)/))) {
      l.permisos = l.permisos.filter((x) => !(x.principal === Number(f![1]) && x.rol === Number(f![2]))); return json(null, 204)
    }
    if (resto === '/roleassignments') return json({ value: [...new Set(l.permisos.map((x) => x.principal))].map((id) => ({ PrincipalId: id, Member: { Title: grupos.get(id)?.Title ?? String(id) } })) })
  }
  if (p.startsWith('/web/GetFileByServerRelativePath')) return new Response(new Blob(['%PDF-1.4 prueba'], { type: 'application/pdf' }))
  return json({ 'odata.error': { message: { value: `No emulado: ${p}` } } }, 501)
}

const original = window.fetch.bind(window)
window.fetch = async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
  const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, location.href)
  await new Promise((ok) => setTimeout(ok, 15))
  if (url.host === 'graph.microsoft.com') return graph(url, init)
  if (url.host === 'grupomafa.sharepoint.com') return sharepoint(url, init)
  if (url.pathname.startsWith('/api/log')) return new Response(null, { status: 204 })
  return original(entrada, init)
}
;(window as unknown as { __emulador: unknown }).__emulador = { listas, archivos, grupos }
