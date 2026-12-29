import config from '../config'
import { listarItems, crearItem, actualizarItem, txt, bool, type Campos } from './comun'
import type { TipoActivo, Licencia, Ref } from './modelos'

export const L_TIPOS = 'CAT_TIPOS_ACTIVO'
export const L_LICENCIAS = 'CAT_LICENCIAS'

// ───────── Tipos de activo ─────────
const aTipo = (id: number, c: Campos): TipoActivo => ({
  id,
  clave: txt(c, 'Title'),
  nombreCarta: txt(c, 'NOMBRE_CARTA'),
  prefijoFolio: txt(c, 'PREFIJO_FOLIO'),
  plantillaCarta: txt(c, 'PLANTILLA_CARTA'),
  camposRequeridos: txt(c, 'CAMPOS_REQUERIDOS').split(',').map((s) => s.trim()).filter(Boolean),
  accesoriosDefecto: txt(c, 'ACCESORIOS_DEFECTO'),
  requierePagare: bool(c, 'REQUIERE_PAGARE'),
  tienePin: bool(c, 'TIENE_PIN'),
  activo: c.ACTIVO === undefined ? true : bool(c, 'ACTIVO'),
})
const deTipo = (t: Omit<TipoActivo, 'id'>): Campos => ({
  Title: t.clave, NOMBRE_CARTA: t.nombreCarta, PREFIJO_FOLIO: t.prefijoFolio, PLANTILLA_CARTA: t.plantillaCarta,
  CAMPOS_REQUERIDOS: t.camposRequeridos.join(','), ACCESORIOS_DEFECTO: t.accesoriosDefecto,
  REQUIERE_PAGARE: t.requierePagare, TIENE_PIN: t.tienePin, ACTIVO: t.activo,
})

export async function listarTipos(): Promise<TipoActivo[]> {
  return (await listarItems(L_TIPOS)).map((i) => aTipo(i.id, i.fields)).sort((a, b) => a.clave.localeCompare(b.clave))
}
export async function crearTipo(t: Omit<TipoActivo, 'id'>) { return (await crearItem(L_TIPOS, deTipo(t))).id }
export async function actualizarTipo(id: number, t: Omit<TipoActivo, 'id'>) { await actualizarItem(L_TIPOS, id, deTipo(t)) }

// ───────── Licencias ─────────
const aLicencia = (id: number, c: Campos): Licencia => ({
  id,
  skuPartNumber: txt(c, 'Title'),
  skuId: txt(c, 'SKU_ID'),
  nombreComercial: txt(c, 'NOMBRE_COMERCIAL'),
  perfilSugerido: txt(c, 'PERFIL_SUGERIDO') as Licencia['perfilSugerido'],
  activo: c.ACTIVO === undefined ? true : bool(c, 'ACTIVO'),
})
const deLicencia = (l: Omit<Licencia, 'id'>): Campos => ({
  Title: l.skuPartNumber, SKU_ID: l.skuId, NOMBRE_COMERCIAL: l.nombreComercial,
  PERFIL_SUGERIDO: l.perfilSugerido || null, ACTIVO: l.activo,
})

export async function listarLicencias(): Promise<Licencia[]> {
  return (await listarItems(L_LICENCIAS)).map((i) => aLicencia(i.id, i.fields)).sort((a, b) => a.nombreComercial.localeCompare(b.nombreComercial))
}
export async function crearLicencia(l: Omit<Licencia, 'id'>) { return (await crearItem(L_LICENCIAS, deLicencia(l))).id }
export async function actualizarLicencia(id: number, l: Omit<Licencia, 'id'>) { await actualizarItem(L_LICENCIAS, id, deLicencia(l)) }

// ───────── Listas existentes (solo lectura) ─────────
let empresas: Promise<Ref[]> | null = null
export function listarEmpresas(): Promise<Ref[]> {
  const e = config.externas?.EMPRESAS ?? { lista: 'EMPRESAS', columna: 'Title' }
  empresas ??= listarItems(e.lista)
    .then((items) => items.map((i) => ({ id: i.id, nombre: txt(i.fields, e.columna ?? 'Title') }))
      .filter((r) => r.nombre).sort((a, b) => a.nombre.localeCompare(b.nombre)))
    .catch((err) => { empresas = null; throw err })
  return empresas
}
