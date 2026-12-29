import { exigir, usuarioActual } from './sesion'
import { graph } from './graph'
import { ErrorValidacion } from './errores'
import { SCOPES_GRAPH, SCOPES_ADMIN_LICENCIAS } from '../auth/msal'
import {
  listarTipos, crearTipo, actualizarTipo, listarLicencias, crearLicencia, actualizarLicencia,
} from '../repos/catalogosRepo'
import { registrarBitacora } from '../repos/bitacoraRepo'
import { columnaDe } from '../repos/activosRepo'
import type { TipoActivo, Licencia, DatosActivo } from '../repos/modelos'
import { sinEspeciales } from '../utils/texto'

type NuevoTipo = Omit<TipoActivo, 'id'>
const t = (clave: string, nombreCarta: string, prefijoFolio: string, req: (keyof DatosActivo)[], accesorios = '', pagare = true, pin = false): NuevoTipo => ({
  clave, nombreCarta, prefijoFolio, plantillaCarta: 'carta-responsiva.html', camposRequeridos: req.map(columnaDe),
  accesoriosDefecto: accesorios, requierePagare: pagare, tienePin: pin, activo: true,
})

/** Tipos acordados: los de la lista anterior más los complementados. */
export const TIPOS_SUGERIDOS: NuevoTipo[] = [
  t('COMPUTADORA', 'LAPTOP', 'COMP', ['numeroSerie', 'procesador', 'ram', 'almacenamiento'], 'CARGADOR', true, true),
  t('CELULAR', 'TELEFONO CELULAR', 'CEL', ['imei', 'numeroTelefono', 'companiaTelefonica'], 'CARGADOR', true, true),
  t('MODEM', 'MODEM', 'MOD', ['numeroSerie'], 'CARGADOR'),
  t('IMPRESORA', 'IMPRESORA', 'IMP', ['numeroSerie'], 'CABLE DE CORRIENTE'),
  t('TABLET', 'TABLETA', 'TAB', ['numeroSerie'], 'CARGADOR', true, true),
  t('ANTENA SATELITAL', 'ANTENA SATELITAL', 'ANT', ['numeroSerie'], 'KIT DE INSTALACION'),
  t('MONITOR', 'MONITOR', 'MON', ['numeroSerie'], 'CABLE DE VIDEO'),
  t('ACCESORIO', 'ACCESORIO', 'ACC', [], '', false),
  t('RADIO', 'RADIO', 'RAD', ['numeroSerie'], 'CARGADOR'),
  t('PROYECTOR', 'PROYECTOR', 'PRY', ['numeroSerie'], 'CABLE DE VIDEO'),
  t('NO BREAK', 'NO BREAK', 'NOB', ['numeroSerie']),
  t('DOCKING', 'DOCKING', 'DOC', ['numeroSerie'], 'CARGADOR'),
]

function limpiarTipo(x: NuevoTipo): NuevoTipo {
  return {
    ...x, clave: sinEspeciales(x.clave), nombreCarta: sinEspeciales(x.nombreCarta), prefijoFolio: sinEspeciales(x.prefijoFolio).replace(/\s/g, ''),
    accesoriosDefecto: sinEspeciales(x.accesoriosDefecto), plantillaCarta: x.plantillaCarta.trim(),
  }
}

export async function guardarTipo(x: NuevoTipo, id?: number) {
  exigir('catalogos')
  const d = limpiarTipo(x)
  if (!d.clave || !d.nombreCarta) throw new ErrorValidacion('Clave y nombre en carta son obligatorios')
  if (d.prefijoFolio.length > 5) throw new ErrorValidacion('El prefijo admite máximo 5 caracteres')
  const repetido = (await listarTipos()).find((y) => y.clave === d.clave && y.id !== id)
  if (repetido) throw new ErrorValidacion(`Ya existe el tipo ${d.clave}`)
  if (id) await actualizarTipo(id, d); else await crearTipo(d)
  await registrarBitacora('CATALOGO', `TIPO:${d.clave}`, id ? 'EDITAR' : 'CREAR', usuarioActual().correo, d)
}

/** Crea los tipos sugeridos que aún no existan. Devuelve cuántos creó. */
export async function crearTiposSugeridos(): Promise<number> {
  exigir('catalogos')
  const existentes = new Set((await listarTipos()).map((x) => x.clave))
  let n = 0
  for (const x of TIPOS_SUGERIDOS) if (!existentes.has(x.clave)) { await crearTipo(x); n++ }
  await registrarBitacora('CATALOGO', 'TIPOS', 'CREAR SUGERIDOS', usuarioActual().correo, { creados: n })
  return n
}

export async function guardarLicencia(x: Omit<Licencia, 'id'>, id?: number) {
  exigir('catalogos')
  const d = { ...x, skuPartNumber: x.skuPartNumber.trim().toUpperCase(), skuId: x.skuId.trim().toLowerCase(), nombreComercial: x.nombreComercial.trim() }
  if (!d.skuPartNumber || !d.skuId || !d.nombreComercial) throw new ErrorValidacion('SKU, GUID y nombre son obligatorios')
  if (!/^[0-9a-f-]{36}$/.test(d.skuId)) throw new ErrorValidacion('El SKU_ID debe ser un GUID')
  const repetido = (await listarLicencias()).find((y) => y.skuPartNumber === d.skuPartNumber && y.id !== id)
  if (repetido) throw new ErrorValidacion(`Ya existe la licencia ${d.skuPartNumber}`)
  if (id) await actualizarLicencia(id, d); else await crearLicencia(d)
  await registrarBitacora('CATALOGO', `LICENCIA:${d.skuPartNumber}`, id ? 'EDITAR' : 'CREAR', usuarioActual().correo, d)
}

export interface SkuTenant { skuId: string; skuPartNumber: string; compradas: number; usadas: number; disponibles: number }

/** Licencias del tenant (requiere Organization.Read.All delegado; se pide solo aquí). */
export async function licenciasDelTenant(): Promise<SkuTenant[]> {
  exigir('catalogos')
  const r = await graph<{ value: { skuId: string; skuPartNumber: string; consumedUnits: number; prepaidUnits: { enabled: number } }[] }>(
    '/subscribedSkus?$select=skuId,skuPartNumber,consumedUnits,prepaidUnits', { scopes: [...SCOPES_GRAPH, ...SCOPES_ADMIN_LICENCIAS] })
  return r.value.map((s) => ({
    skuId: s.skuId, skuPartNumber: s.skuPartNumber, compradas: s.prepaidUnits.enabled, usadas: s.consumedUnits,
    disponibles: Math.max(0, s.prepaidUnits.enabled - s.consumedUnits),
  })).sort((a, b) => a.skuPartNumber.localeCompare(b.skuPartNumber))
}
