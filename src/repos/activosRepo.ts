import { listarItems, leerItem, crearItem, actualizarItem, txt, numero, busquedaId, fecha, type Campos, type Item, folioTemporal } from './comun'
import { usuariosSitio } from './usuariosRepo'
import type { Activo, DatosActivo, PersonaRef } from './modelos'
import type { EstatusActivo, Condicion } from '../utils/estatus'

export const L_ACTIVOS = 'ACTIVOS'

/** Campo del modelo → columna interna. Fuente única del mapeo. */
export const COLUMNAS: Record<keyof DatosActivo, string> = {
  tipoId: 'TIPOLookupId',
  marca: 'MARCA',
  modelo: 'MODELO',
  numeroSerie: 'NUMERO_SERIE',
  estatus: 'ESTATUS',
  condicion: 'CONDICION',
  empresaId: 'EMPRESALookupId',
  procesador: 'PROCESADOR',
  ram: 'RAM',
  almacenamiento: 'ALMACENAMIENTO',
  gpu: 'GPU',
  sistemaOperativo: 'SISTEMA_OPERATIVO',
  macAddress: 'MAC_ADDRESS',
  numeroTelefono: 'NUMERO_TELEFONO',
  companiaTelefonica: 'COMPANIA_TELEFONICA',
  iccid: 'ICCID',
  planTelefonico: 'PLAN_TELEFONICO',
  imei: 'IMEI',
  imei2: 'IMEI2',
  accesorios: 'ACCESORIOS',
  precioCompra: 'PRECIO_COMPRA',
  valorReposicion: 'VALOR_REPOSICION',
  fechaCompra: 'FECHA_COMPRA',
  factura: 'FACTURA',
  idOrigen: 'ID_ORIGEN',
  comentarios: 'COMENTARIOS',
}

/** Columna interna (sin LookupId) por nombre de campo del modelo; la usa CAMPOS_REQUERIDOS del tipo. */
export const columnaDe = (k: keyof DatosActivo) => COLUMNAS[k].replace(/LookupId$/, '')

function aActivo(i: Item, personas: Map<number, PersonaRef>): Activo {
  const c = i.fields
  const pid = busquedaId(c, 'PERSONA_ASIGNADA')
  return {
    id: i.id,
    folio: txt(c, 'Title'),
    tipoId: busquedaId(c, 'TIPO'),
    marca: txt(c, 'MARCA'),
    modelo: txt(c, 'MODELO'),
    numeroSerie: txt(c, 'NUMERO_SERIE'),
    estatus: (txt(c, 'ESTATUS') || 'DISPONIBLE') as EstatusActivo,
    condicion: txt(c, 'CONDICION') as Condicion | '',
    empresaId: busquedaId(c, 'EMPRESA'),
    procesador: txt(c, 'PROCESADOR'),
    ram: txt(c, 'RAM'),
    almacenamiento: txt(c, 'ALMACENAMIENTO'),
    gpu: txt(c, 'GPU'),
    sistemaOperativo: txt(c, 'SISTEMA_OPERATIVO'),
    macAddress: txt(c, 'MAC_ADDRESS'),
    numeroTelefono: txt(c, 'NUMERO_TELEFONO'),
    companiaTelefonica: txt(c, 'COMPANIA_TELEFONICA'),
    iccid: txt(c, 'ICCID'),
    planTelefonico: txt(c, 'PLAN_TELEFONICO'),
    imei: txt(c, 'IMEI'),
    imei2: txt(c, 'IMEI2'),
    accesorios: txt(c, 'ACCESORIOS'),
    precioCompra: numero(c, 'PRECIO_COMPRA'),
    valorReposicion: numero(c, 'VALOR_REPOSICION'),
    fechaCompra: fecha(c, 'FECHA_COMPRA'),
    factura: txt(c, 'FACTURA'),
    idOrigen: txt(c, 'ID_ORIGEN'),
    comentarios: txt(c, 'COMENTARIOS'),
    personaAsignada: pid == null ? null : personas.get(pid) ?? { id: pid, nombre: `Usuario ${pid}`, correo: '' },
    altaId: busquedaId(c, 'ALTA'),
    fechaAsignacion: fecha(c, 'FECHA_ASIGNACION'),
    tienePin: !!txt(c, 'PIN_CIFRADO'),
    creado: i.createdDateTime,
    modificado: i.lastModifiedDateTime,
  }
}

/** Convierte cambios del modelo a columnas; números y fechas vacías se mandan como null. */
export function aCampos(d: Partial<DatosActivo>): Campos {
  const r: Campos = {}
  for (const [k, v] of Object.entries(d) as [keyof DatosActivo, unknown][]) {
    const col = COLUMNAS[k]
    if (col.endsWith('LookupId')) r[col] = v == null ? null : String(v)
    else r[col] = v === '' && (k === 'condicion' || k === 'companiaTelefonica') ? null : v
  }
  return r
}

export async function listarActivos(): Promise<Activo[]> {
  const [items, personas] = await Promise.all([listarItems(L_ACTIVOS), usuariosSitio().catch(() => new Map<number, PersonaRef>())])
  return items.map((i) => aActivo(i, personas))
}

export async function leerActivo(id: number): Promise<Activo> {
  const [i, personas] = await Promise.all([leerItem(L_ACTIVOS, id), usuariosSitio().catch(() => new Map<number, PersonaRef>())])
  return aActivo(i, personas)
}

/** Busca activos por una columna indexada (serie, IMEI, ICCID, ID_ORIGEN) para validar duplicados. */
export async function buscarPor(columna: 'NUMERO_SERIE' | 'IMEI' | 'ICCID' | 'ID_ORIGEN' | 'NUMERO_TELEFONO', valor: string): Promise<number[]> {
  const v = valor.trim()
  if (!v) return []
  const items = await listarItems(L_ACTIVOS, {
    filtro: `fields/${columna} eq '${v.replace(/'/g, "''")}'`,
    respaldo: (c) => txt(c, columna).trim().toUpperCase() === v.toUpperCase(),
  })
  return items.map((i) => i.id)
}

export async function crearActivo(campos: Campos): Promise<number> {
  return (await crearItem(L_ACTIVOS, { Title: folioTemporal(), ...campos })).id
}

export async function actualizarActivo(id: number, campos: Campos): Promise<void> {
  await actualizarItem(L_ACTIVOS, id, campos)
}
