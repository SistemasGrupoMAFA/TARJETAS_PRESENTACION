// Acceso genérico a listas de SharePoint vía Graph. Lo único que cambia al migrar a la API C#.
import { graph, graphTodo, idSitio, idLista, PREFER_NO_INDEX } from '../services/graph'
import { sp, literal } from '../services/sharepoint'
import { ErrorApi } from '../services/errores'

export type Campos = Record<string, unknown>

/** Folio temporal único mientras se obtiene el ID (Title es único: un valor fijo chocaría entre dos altas simultáneas). */
export const folioTemporal = () => `TMP-${crypto.randomUUID()}`
export interface Item { id: number; fields: Campos; createdDateTime: string; lastModifiedDateTime: string }

interface ItemGraph { id: string; fields: Campos; createdDateTime: string; lastModifiedDateTime: string }
const aItem = (i: ItemGraph): Item => ({ ...i, id: Number(i.id) })

async function base(lista: string) {
  return `/sites/${await idSitio()}/lists/${await idLista(lista)}`
}

/** Lista elementos. Si el filtro falla (columna sin índice), trae todo y filtra en memoria con `respaldo`. */
export async function listarItems(lista: string, op: { filtro?: string; respaldo?: (c: Campos) => boolean; orden?: string } = {}): Promise<Item[]> {
  const b = await base(lista)
  const q = `${b}/items?expand=fields&$top=500${op.filtro ? `&$filter=${encodeURIComponent(op.filtro)}` : ''}${op.orden ? `&$orderby=${op.orden}` : ''}`
  try {
    return (await graphTodo<ItemGraph>(q, { headers: PREFER_NO_INDEX })).map(aItem)
  } catch (e) {
    if (!op.filtro || !op.respaldo || !(e instanceof ErrorApi) || e.status !== 400) throw e
    const todos = (await graphTodo<ItemGraph>(`${b}/items?expand=fields&$top=500`)).map(aItem)
    return todos.filter((i) => op.respaldo!(i.fields))
  }
}

export async function leerItem(lista: string, id: number): Promise<Item> {
  return aItem(await graph<ItemGraph>(`${await base(lista)}/items/${id}?expand=fields`))
}

export async function crearItem(lista: string, campos: Campos): Promise<Item> {
  // Al crear se omiten los vacíos: una columna sin dato no necesita valor.
  const c = Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== null && v !== undefined && v !== ''))
  return aItem(await graph<ItemGraph>(`${await base(lista)}/items`, { method: 'POST', body: { fields: c } }))
}

export async function actualizarItem(lista: string, id: number, campos: Campos): Promise<void> {
  const c = limpiar(campos)
  const vacios = Object.keys(campos).filter((k) => campos[k] === null && k.endsWith('LookupId'))
  if (Object.keys(c).length) await graph(`${await base(lista)}/items/${id}/fields`, { method: 'PATCH', body: c })
  if (vacios.length) await vaciarCampos(lista, id, vacios.map((k) => k.replace(/LookupId$/, '')))
}

export async function eliminarItem(lista: string, id: number): Promise<void> {
  await graph(`${await base(lista)}/items/${id}`, { method: 'DELETE' })
}

/** Graph no envía null a búsquedas/personas: esos se vacían por REST (ver vaciarCampos). */
function limpiar(c: Campos): Campos {
  const r: Campos = {}
  for (const [k, v] of Object.entries(c)) {
    if (v === undefined) continue
    if (v === null && k.endsWith('LookupId')) continue
    r[k] = v
  }
  return r
}

/** Vacía columnas de búsqueda o persona (Graph no acepta null en *LookupId). */
export async function vaciarCampos(lista: string, id: number, campos: string[]): Promise<void> {
  const r = await sp<{ value: { FieldName: string; HasException: boolean; ErrorMessage?: string }[] }>(
    `/web/lists/getbytitle('${literal(lista)}')/items(${id})/validateUpdateListItem`,
    { method: 'POST', body: { formValues: campos.map((FieldName) => ({ FieldName, FieldValue: '' })), bNewDocumentUpdate: false } })
  const mal = r.value.find((v) => v.HasException)
  if (mal) throw new Error(`No se pudo vaciar ${mal.FieldName}: ${mal.ErrorMessage ?? ''}`)
}

// ───────── Lectura tipada de campos ─────────
export const txt = (c: Campos, k: string) => (c[k] == null ? '' : String(c[k]))
export const numero = (c: Campos, k: string): number | null => {
  const v = c[k]; if (v == null || v === '') return null
  const n = Number(v); return Number.isFinite(n) ? n : null
}
export const busquedaId = (c: Campos, k: string): number | null => numero(c, `${k}LookupId`)
export const bool = (c: Campos, k: string) => c[k] === true || c[k] === 'true' || c[k] === 1
export const fecha = (c: Campos, k: string): string | null => (c[k] ? String(c[k]) : null)

/** Escribe una columna de hipervínculo (Graph no la escribe de forma confiable). */
export async function fijarEnlace(lista: string, id: number, campo: string, url: string, descripcion: string): Promise<void> {
  const r = await sp<{ value: { FieldName: string; HasException: boolean; ErrorMessage?: string }[] }>(
    `/web/lists/getbytitle('${literal(lista)}')/items(${id})/validateUpdateListItem`,
    { method: 'POST', body: { formValues: [{ FieldName: campo, FieldValue: `${url}, ${descripcion.replace(/,/g, ' ')}` }], bNewDocumentUpdate: false } })
  const mal = r.value.find((v) => v.HasException)
  if (mal) throw new Error(`No se pudo guardar ${campo}: ${mal.ErrorMessage ?? ''}`)
}
