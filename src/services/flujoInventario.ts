// Reglas de negocio del inventario: validación, alta, edición y cambios de estatus con historial.
import { exigir, usuarioActual } from './sesion'
import { ErrorValidacion } from './errores'
import { log } from './log'
import {
  leerActivo, crearActivo, actualizarActivo, buscarPor, aCampos, columnaDe, COLUMNAS,
} from '../repos/activosRepo'
import { crearMovimiento, ponerFolioMovimiento } from '../repos/movimientosRepo'
import { asegurarUsuario } from '../repos/usuariosRepo'
import { registrarBitacora } from '../repos/bitacoraRepo'
import type { Activo, DatosActivo, TipoActivo, PersonaRef } from '../repos/modelos'
import {
  ACCIONES, TRANSICIONES, LIBERA_PERSONA, estatusDestino, type Accion, type Condicion, type TipoMovimiento, type EstatusActivo,
} from '../utils/estatus'
import { sinEspeciales, folio } from '../utils/texto'
import { anio, fechaAGuardar } from '../utils/fechas'

export const ACTIVO_VACIO: DatosActivo = {
  tipoId: null, marca: '', modelo: '', numeroSerie: '', estatus: 'DISPONIBLE', condicion: 'NUEVO', empresaId: null,
  procesador: '', ram: '', almacenamiento: '', gpu: '', sistemaOperativo: '', macAddress: '',
  numeroTelefono: '', companiaTelefonica: '', iccid: '', planTelefonico: '', imei: '', imei2: '',
  accesorios: '', precioCompra: null, valorReposicion: null, fechaCompra: null, factura: '', idOrigen: '', comentarios: '',
}

export const ETIQUETAS: Record<keyof DatosActivo, string> = {
  tipoId: 'Tipo', marca: 'Marca', modelo: 'Modelo', numeroSerie: 'Número de serie', estatus: 'Estatus',
  condicion: 'Condición', empresaId: 'Empresa', procesador: 'Procesador', ram: 'RAM', almacenamiento: 'Almacenamiento',
  gpu: 'GPU', sistemaOperativo: 'Sistema operativo', macAddress: 'MAC address', numeroTelefono: 'Número telefónico',
  companiaTelefonica: 'Compañía telefónica', iccid: 'ICCID (SIM)', planTelefonico: 'Plan telefónico', imei: 'IMEI',
  imei2: 'IMEI 2', accesorios: 'Accesorios', precioCompra: 'Precio de compra', valorReposicion: 'Valor de reposición',
  fechaCompra: 'Fecha de compra', factura: 'Factura', idOrigen: 'ID de origen', comentarios: 'Comentarios',
}

const MAYUS: (keyof DatosActivo)[] = ['marca', 'modelo', 'numeroSerie', 'procesador', 'ram', 'almacenamiento', 'gpu',
  'sistemaOperativo', 'accesorios', 'planTelefonico', 'factura']
const DIGITOS: (keyof DatosActivo)[] = ['numeroTelefono', 'imei', 'imei2', 'iccid']

/** Homologa valores: mayúsculas sin acentos, dígitos limpios, MAC con dos puntos. */
export function normalizar(d: DatosActivo): DatosActivo {
  const r = { ...d }
  for (const k of MAYUS) (r[k] as string) = sinEspeciales(String(r[k] ?? ''))
  for (const k of DIGITOS) (r[k] as string) = String(r[k] ?? '').replace(/\D/g, '')
  const mac = r.macAddress.replace(/[^0-9a-f]/gi, '').toUpperCase()
  r.macAddress = mac.length === 12 ? mac.match(/.{2}/g)!.join(':') : r.macAddress.trim().toUpperCase()
  r.comentarios = sinEspeciales(r.comentarios, { mayusculas: false })
  return r
}

/** Devuelve los errores de validación (vacío = válido). No consulta duplicados. */
export function validar(d: DatosActivo, tipo: TipoActivo | undefined): string[] {
  const e: string[] = []
  if (!d.tipoId || !tipo) e.push('Elige el tipo de activo')
  if (!d.marca) e.push('La marca es obligatoria')
  if (!d.modelo) e.push('El modelo es obligatorio')
  if (!d.empresaId) e.push('Elige la empresa')
  if (!d.numeroSerie && !d.imei) e.push('Captura el número de serie o el IMEI')
  if (tipo) {
    for (const col of tipo.camposRequeridos) {
      const k = (Object.keys(COLUMNAS) as (keyof DatosActivo)[]).find((x) => columnaDe(x) === col.toUpperCase())
      if (k && (d[k] == null || d[k] === '')) e.push(`${ETIQUETAS[k]} es obligatorio para ${tipo.clave}`)
    }
  }
  if (d.imei && d.imei.length !== 15) e.push('El IMEI debe tener 15 dígitos')
  if (d.imei2 && d.imei2.length !== 15) e.push('El IMEI 2 debe tener 15 dígitos')
  if (d.iccid && (d.iccid.length < 19 || d.iccid.length > 22)) e.push('El ICCID debe tener de 19 a 22 dígitos')
  if (d.numeroTelefono && d.numeroTelefono.length !== 10) e.push('El número telefónico debe tener 10 dígitos')
  if (d.macAddress && !/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(d.macAddress)) e.push('MAC address inválida (AA:BB:CC:DD:EE:FF)')
  if (d.precioCompra != null && d.precioCompra < 0) e.push('El precio no puede ser negativo')
  if (d.valorReposicion != null && d.valorReposicion < 0) e.push('El valor de reposición no puede ser negativo')
  return e
}

/** Revisa que serie, IMEI e ICCID no estén en otro activo. */
export async function duplicados(d: DatosActivo, idPropio?: number): Promise<string[]> {
  const e: string[] = []
  const revisar = async (col: 'NUMERO_SERIE' | 'IMEI' | 'ICCID', v: string, etiqueta: string) => {
    if (!v) return
    const ids = (await buscarPor(col, v)).filter((x) => x !== idPropio)
    if (ids.length) e.push(`${etiqueta} ${v} ya está registrado en otro activo`)
  }
  await Promise.all([
    revisar('NUMERO_SERIE', d.numeroSerie, 'La serie'),
    revisar('IMEI', d.imei, 'El IMEI'),
    revisar('IMEI', d.imei2, 'El IMEI 2'),
    revisar('ICCID', d.iccid, 'El ICCID'),
  ])
  return e
}

let miIdSitio: Promise<PersonaRef> | null = null
function yo(): Promise<PersonaRef> {
  miIdSitio ??= asegurarUsuario(usuarioActual().correo).catch((e) => { miIdSitio = null; throw e })
  return miIdSitio
}

async function movimiento(activoId: number, tipo: TipoMovimiento, o: {
  personaId?: number | null; anterior?: EstatusActivo | null; nuevo?: EstatusActivo | null
  condicion?: Condicion | '' | null; fecha?: string; comentarios?: string
}) {
  const realizo = await yo()
  const m = await crearMovimiento({
    activoId, tipo, personaId: o.personaId ?? null, estatusAnterior: o.anterior ?? null, estatusNuevo: o.nuevo ?? null,
    condicion: o.condicion || null, fecha: o.fecha ?? new Date().toISOString(), realizoId: realizo.id,
    comentarios: o.comentarios ?? '',
  })
  await ponerFolioMovimiento(m.id, folio('MOV', m.id, anio()))
}

export async function crearNuevoActivo(datos: DatosActivo, tipo: TipoActivo | undefined): Promise<number> {
  exigir('editarInventario')
  const d = normalizar({ ...datos, estatus: 'DISPONIBLE' })
  const errores = [...validar(d, tipo), ...(await duplicados(d))]
  if (errores.length) throw new ErrorValidacion(errores.join('\n'))
  const id = await crearActivo(aCampos({ ...d, fechaCompra: fechaAGuardar(d.fechaCompra) }))
  const f = folio(tipo?.prefijoFolio || 'ACT', id)
  await actualizarActivo(id, { Title: f })
  await movimiento(id, 'ALTA INVENTARIO', { nuevo: 'DISPONIBLE', condicion: d.condicion })
  await registrarBitacora('ACTIVO', f, 'CREAR', usuarioActual().correo, { tipo: tipo?.clave, serie: d.numeroSerie })
  log.info('activo.crear', { id, folio: f })
  return id
}

export async function editarActivo(original: Activo, datos: DatosActivo, tipo: TipoActivo | undefined): Promise<void> {
  exigir('editarInventario')
  const d = normalizar({ ...datos, estatus: original.estatus })
  const errores = [...validar(d, tipo), ...(await duplicados(d, original.id))]
  if (errores.length) throw new ErrorValidacion(errores.join('\n'))
  const cambios: Partial<DatosActivo> = {}
  const antes: Record<string, unknown> = {}
  for (const k of Object.keys(COLUMNAS) as (keyof DatosActivo)[]) {
    if (k === 'estatus') continue
    const nuevo = k === 'fechaCompra' ? d.fechaCompra?.slice(0, 10) ?? null : d[k]
    const viejo = k === 'fechaCompra' ? original.fechaCompra?.slice(0, 10) ?? null : original[k]
    if ((nuevo ?? '') !== (viejo ?? '')) { (cambios as Record<string, unknown>)[k] = nuevo; antes[k] = viejo }
  }
  if (!Object.keys(cambios).length) return
  if ('fechaCompra' in cambios) cambios.fechaCompra = fechaAGuardar(cambios.fechaCompra)
  await actualizarActivo(original.id, aCampos(cambios))
  const lista = Object.keys(cambios).map((k) => ETIQUETAS[k as keyof DatosActivo]).join(', ')
  await movimiento(original.id, 'CAMBIO DE DATOS', {
    personaId: original.personaAsignada?.id, anterior: original.estatus, nuevo: original.estatus, comentarios: `Cambió: ${lista}`,
  })
  await registrarBitacora('ACTIVO', original.folio, 'EDITAR', usuarioActual().correo, { antes, despues: cambios })
}

export interface DatosAccion {
  correoPersona?: string
  condicion?: Condicion | ''
  motivo?: string
  fecha?: string // AAAA-MM-DD
}

export async function ejecutarAccion(activoId: number, accion: Accion, datos: DatosAccion): Promise<Activo> {
  exigir(accion === 'baja' ? 'darDeBajaActivo' : 'editarInventario')
  const a = await leerActivo(activoId) // estado fresco: evita actuar sobre datos viejos
  if (!TRANSICIONES[a.estatus].includes(accion)) {
    throw new ErrorValidacion(`No se puede "${ACCIONES[accion].etiqueta}" un activo ${a.estatus}`)
  }
  const def = ACCIONES[accion]
  if (def.pideMotivo && !datos.motivo?.trim()) throw new ErrorValidacion('Escribe el motivo')
  let persona = a.personaAsignada
  if (def.pidePersona) {
    if (!datos.correoPersona) throw new ErrorValidacion('Elige a la persona')
    persona = await asegurarUsuario(datos.correoPersona)
  }
  const nuevo = estatusDestino(accion, !!a.personaAsignada)
  const fechaMov = datos.fecha ? fechaAGuardar(datos.fecha)! : new Date().toISOString()
  const campos: Record<string, unknown> = { ESTATUS: nuevo }
  if (datos.condicion) campos.CONDICION = datos.condicion
  if (accion === 'asignar') {
    campos.PERSONA_ASIGNADALookupId = String(persona!.id)
    campos.FECHA_ASIGNACION = fechaMov
  }
  if (LIBERA_PERSONA.includes(accion)) {
    campos.PERSONA_ASIGNADALookupId = null
    campos.ALTALookupId = null
    campos.FECHA_ASIGNACION = null
  }
  await actualizarActivo(a.id, campos)
  await movimiento(a.id, def.movimiento, {
    personaId: persona?.id ?? null, anterior: a.estatus, nuevo, condicion: datos.condicion,
    fecha: fechaMov, comentarios: sinEspeciales(datos.motivo ?? '', { mayusculas: false }),
  })
  await registrarBitacora('ACTIVO', a.folio, def.movimiento, usuarioActual().correo, { de: a.estatus, a: nuevo, persona: persona?.correo })
  log.info('activo.accion', { id: a.id, accion, de: a.estatus, a: nuevo })
  return leerActivo(a.id)
}
