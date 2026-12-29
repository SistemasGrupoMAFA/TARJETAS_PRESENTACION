// Migración desde CATALOGO_DE_ACTIVOS y MOVIMIENTO_DE_ACTIVOS hacia ACTIVOS, MOVIMIENTOS_ACTIVOS
// y CARTAS_RESPONSIVAS. Flujo: leer → homologar valores → vista previa → ejecutar.
// Es idempotente por activo: un registro con ID_ORIGEN ya migrado se omite.
// Los PIN no se migran aquí: se cifran en la fase 3 (la lista anterior queda en solo lectura).
import config from '../config'
import { exigir, usuarioActual } from './sesion'
import { log } from './log'
import { leerOrigen, type ListaOrigen } from '../repos/origenRepo'
import { listarActivos, crearActivo, actualizarActivo, aCampos } from '../repos/activosRepo'
import { crearMovimiento, ponerFolioMovimiento } from '../repos/movimientosRepo'
import { crearCarta, actualizarCarta } from '../repos/cartasRepo'
import { fijarEnlace, txt, numero, type Item } from '../repos/comun'
import { listarTipos, listarEmpresas } from '../repos/catalogosRepo'
import { usuariosSitio, asegurarUsuario } from '../repos/usuariosRepo'
import { adjuntosDeItem, descargarAdjunto, subirArchivo, etiquetarArchivo } from '../repos/archivosRepo'
import { registrarBitacora } from '../repos/bitacoraRepo'
import type { DatosActivo, TipoActivo, Ref, PersonaRef } from '../repos/modelos'
import { ACTIVO_VACIO, normalizar } from './flujoInventario'
import { ESTATUS_ACTIVO, type EstatusActivo, type TipoMovimiento } from '../utils/estatus'
import { sinEspeciales, nombreSeguro, folio } from '../utils/texto'
import { anio } from '../utils/fechas'
import { descargarBlob } from './descargas'

const L_CATALOGO = () => config.migracion?.catalogo ?? 'CATALOGO_DE_ACTIVOS'
const L_MOVS = () => config.migracion?.movimientos ?? 'MOVIMIENTO_DE_ACTIVOS'

// ───────── Lectura ─────────
export interface Origen {
  catalogo: ListaOrigen
  movimientos: ListaOrigen
  tipos: TipoActivo[]
  empresas: Ref[]
  personas: Map<number, PersonaRef>
  yaMigrados: Set<string>
  valores: { tipos: string[]; estatus: string[]; empresas: string[] }
  columnasFaltantes: string[]
}

/** Nombres visibles esperados en las listas anteriores. */
const C = {
  tipo: 'TIPO', marca: 'NOMBRE', modelo: 'MODELO', estatus: 'ESTATUS', serie: 'SERIE', mac: 'MAC_ADDRESS', ram: 'RAM',
  disco: 'DISCO DURO', gpu: 'GPU', so: 'SO', procesador: 'PROCESADOR', numero: 'NUMERO', imei: 'IMEI', imei2: 'IMEI2',
  precio: 'PRECIO', fechaCompra: 'FECHA_COMPRA', empresa: 'EMPRESA', comentarios: 'COMENTARIOS',
}
const M = { persona: 'NOMBRE', pin: 'PIN', serie: 'NO_SERIE', estatus: 'ESTATUS', comentarios: 'Comentarios', fechaEntrega: 'FECHA_ENTREGA' }

const valor = (o: ListaOrigen, i: Item, visible: string) => {
  const k = o.interno(visible)
  return k ? txt(i.fields, k).trim() : ''
}
const distintos = (o: ListaOrigen, visible: string) =>
  [...new Set(o.items.map((i) => sinEspeciales(valor(o, i, visible))))].sort()

export async function leer(): Promise<Origen> {
  exigir('migracion')
  const [catalogo, movimientos, tipos, empresas, personas, activos] = await Promise.all([
    leerOrigen(L_CATALOGO()), leerOrigen(L_MOVS()), listarTipos(), listarEmpresas(), usuariosSitio(), listarActivos(),
  ])
  const columnasFaltantes = [
    ...Object.values(C).filter((v) => !catalogo.interno(v)).map((v) => `${catalogo.titulo}.${v}`),
    ...Object.values(M).filter((v) => !movimientos.interno(v)).map((v) => `${movimientos.titulo}.${v}`),
  ]
  return {
    catalogo, movimientos, tipos, empresas, personas,
    yaMigrados: new Set(activos.map((a) => a.idOrigen).filter(Boolean)),
    valores: { tipos: distintos(catalogo, C.tipo), estatus: distintos(catalogo, C.estatus), empresas: distintos(catalogo, C.empresa) },
    columnasFaltantes,
  }
}

// ───────── Homologación ─────────
export interface Mapeos {
  tipos: Record<string, number | null>     // valor anterior → id CAT_TIPOS_ACTIVO
  estatus: Record<string, EstatusActivo | ''>
  empresas: Record<string, number | null>  // valor anterior → id EMPRESAS
}

const CLAVE_MAPEOS = 'altasActivos.mapeosMigracion'

export function mapeosSugeridos(o: Origen): Mapeos {
  let guardados: Partial<Mapeos> = {}
  try { guardados = JSON.parse(localStorage.getItem(CLAVE_MAPEOS) ?? '{}') } catch { /* sin almacenamiento */ }
  const m: Mapeos = { tipos: {}, estatus: {}, empresas: {} }
  for (const v of o.valores.tipos) m.tipos[v] = guardados.tipos?.[v] ?? o.tipos.find((t) => t.clave === v)?.id ?? null
  for (const v of o.valores.estatus) {
    const sug = (ESTATUS_ACTIVO as string[]).includes(v) ? v : v === 'EN USO' ? 'ASIGNADO' : ''
    m.estatus[v] = guardados.estatus?.[v] ?? sug as EstatusActivo | ''
  }
  for (const v of o.valores.empresas) {
    m.empresas[v] = guardados.empresas?.[v] ?? o.empresas.find((e) => sinEspeciales(e.nombre) === v)?.id ?? null
  }
  return m
}

export function guardarMapeos(m: Mapeos) {
  try { localStorage.setItem(CLAVE_MAPEOS, JSON.stringify(m)) } catch { /* sin almacenamiento */ }
}

// ───────── Vista previa ─────────
export interface MovPlan { tipo: TipoMovimiento; fecha: string; personaId: number | null; anterior: EstatusActivo | null; nuevo: EstatusActivo | null; comentarios: string }
export interface CartaPlan { origenId: number; personaId: number; estatus: 'FIRMADA' | 'LIBERADA'; fechaEntrega: string | null; liberacion: string | null }

export interface Fila {
  origenId: number
  datos: DatosActivo
  tipo?: TipoActivo
  estado: 'MIGRAR' | 'YA MIGRADO' | 'ERROR'
  errores: string[]
  avisos: string[]
  persona: PersonaRef | null
  fechaAsignacion: string | null
  creado: string
  movimientos: MovPlan[]
  cartas: CartaPlan[]
  faltaResponsiva: boolean
  pinPendiente: boolean
}

export interface Vista {
  filas: Fila[]
  huerfanos: { id: number; serie: string; persona: string }[]
  resumen: { migrar: number; yaMigrados: number; errores: number; cartas: number; faltaResponsiva: number; pines: number }
}

export function vistaPrevia(o: Origen, m: Mapeos): Vista {
  const cat = o.catalogo, mov = o.movimientos
  const kPersona = mov.interno(M.persona)
  const movsPorSerie = new Map<string, Item[]>()
  for (const i of mov.items) {
    const s = sinEspeciales(valor(mov, i, M.serie))
    if (!s) continue
    movsPorSerie.set(s, [...(movsPorSerie.get(s) ?? []), i])
  }
  const series = new Map<string, number>()
  const usadas = new Set<string>()
  const filas: Fila[] = cat.items.map((i) => {
    const v = (k: keyof typeof C) => valor(cat, i, C[k])
    const errores: string[] = []
    const avisos: string[] = []
    const tipoId = m.tipos[sinEspeciales(v('tipo'))] ?? null
    const tipo = o.tipos.find((t) => t.id === tipoId)
    const estatusMapeado = m.estatus[sinEspeciales(v('estatus'))] || ''
    const empresaId = m.empresas[sinEspeciales(v('empresa'))] ?? null
    const precio = numero(i.fields, cat.interno(C.precio) ?? '')
    const fc = cat.interno(C.fechaCompra) ? txt(i.fields, cat.interno(C.fechaCompra)!) : ''
    const datos = normalizar({
      ...ACTIVO_VACIO,
      tipoId, marca: v('marca'), modelo: v('modelo'), numeroSerie: v('serie'), empresaId,
      macAddress: v('mac'), ram: v('ram'), almacenamiento: v('disco'), gpu: v('gpu'), sistemaOperativo: v('so'),
      procesador: v('procesador'), numeroTelefono: v('numero'), imei: v('imei'), imei2: v('imei2'),
      precioCompra: precio, fechaCompra: fc || null, idOrigen: String(i.id),
      comentarios: [v('comentarios'), `MIGRADO DE ${cat.titulo} #${i.id}`].filter(Boolean).join(' | '),
      condicion: '',
    })
    if (!tipoId) errores.push(`Tipo "${v('tipo') || '(vacío)'}" sin homologar`)
    if (!empresaId) errores.push(`Empresa "${v('empresa') || '(vacía)'}" sin homologar`)
    if (!estatusMapeado) errores.push(`Estatus "${v('estatus') || '(vacío)'}" sin homologar`)
    if (!datos.marca) errores.push('Sin marca (columna NOMBRE)')
    if (!datos.modelo) avisos.push('Sin modelo')
    if (!datos.numeroSerie && !datos.imei) errores.push('Sin serie ni IMEI')
    if (datos.imei && datos.imei.length !== 15) avisos.push('IMEI con longitud distinta de 15')
    if (datos.numeroSerie) {
      const previo = series.get(datos.numeroSerie)
      if (previo) errores.push(`Serie repetida con el registro #${previo}`)
      else series.set(datos.numeroSerie, i.id)
    }

    // Historial desde MOVIMIENTO_DE_ACTIVOS
    const relacionados = (datos.numeroSerie ? movsPorSerie.get(datos.numeroSerie) : undefined) ?? []
    if (datos.numeroSerie && relacionados.length) usadas.add(datos.numeroSerie)
    const fechaDe = (r: Item) => valor(mov, r, M.fechaEntrega) || r.createdDateTime
    const orden = [...relacionados].sort((a, b) => fechaDe(a).localeCompare(fechaDe(b)))
    const enUso = orden.filter((r) => sinEspeciales(valor(mov, r, M.estatus)) === 'EN USO')
    if (enUso.length > 1) avisos.push(`${enUso.length} registros EN USO: se toma el más reciente`)
    const actual = enUso.at(-1)
    const movimientos: MovPlan[] = []
    const cartas: CartaPlan[] = []
    let faltaResponsiva = false
    let pinPendiente = false
    for (const r of orden) {
      const pid = kPersona ? numero(r.fields, `${kPersona}LookupId`) : null
      const f = fechaDe(r)
      const comentario = valor(mov, r, M.comentarios)
      if (valor(mov, r, M.pin)) pinPendiente = true
      const tieneAdjuntos = r.fields.Attachments === true
      if (/FALTA\s+RESPONSIVA/i.test(comentario) && r === actual) faltaResponsiva = true
      if (!pid) { avisos.push(`Movimiento #${r.id} sin persona`); continue }
      movimientos.push({ tipo: 'ASIGNACION', fecha: f, personaId: pid, anterior: 'DISPONIBLE', nuevo: 'ASIGNADO', comentarios: `MIGRADO ${mov.titulo} #${r.id}${comentario ? ` | ${sinEspeciales(comentario, { mayusculas: false })}` : ''}` })
      if (r !== actual) {
        movimientos.push({ tipo: 'DEVOLUCION', fecha: r.lastModifiedDateTime, personaId: pid, anterior: 'ASIGNADO', nuevo: 'DISPONIBLE', comentarios: `MIGRADO ${mov.titulo} #${r.id} (fecha aproximada)` })
      }
      if (tieneAdjuntos) cartas.push({ origenId: r.id, personaId: pid, estatus: r === actual ? 'FIRMADA' : 'LIBERADA', fechaEntrega: f, liberacion: r === actual ? null : r.lastModifiedDateTime })
      else if (r === actual && !faltaResponsiva) faltaResponsiva = true
    }

    // Estatus final
    let estatus: EstatusActivo = estatusMapeado || 'DISPONIBLE'
    let persona: PersonaRef | null = null
    let fechaAsignacion: string | null = null
    const pidActual = actual && kPersona ? numero(actual.fields, `${kPersona}LookupId`) : null
    if (pidActual) {
      if (estatus !== 'ASIGNADO') avisos.push(`Estatus ${estatus} pero hay un registro EN USO: queda ASIGNADO`)
      estatus = 'ASIGNADO'
      persona = o.personas.get(pidActual) ?? { id: pidActual, nombre: `Usuario ${pidActual}`, correo: '' }
      fechaAsignacion = fechaDe(actual!)
    } else if (estatus === 'ASIGNADO' || estatus === 'RESERVADO') {
      avisos.push(`Estatus ${estatus} sin registro EN USO: queda DISPONIBLE`)
      estatus = 'DISPONIBLE'
    }
    datos.estatus = estatus

    const ya = o.yaMigrados.has(String(i.id))
    return {
      origenId: i.id, datos, tipo, persona, fechaAsignacion, creado: i.createdDateTime, movimientos, cartas,
      faltaResponsiva: estatus === 'ASIGNADO' && faltaResponsiva, pinPendiente,
      estado: ya ? 'YA MIGRADO' : errores.length ? 'ERROR' : 'MIGRAR', errores, avisos,
    }
  })
  const huerfanos = mov.items
    .filter((i) => { const s = sinEspeciales(valor(mov, i, M.serie)); return !s || !usadas.has(s) })
    .map((i) => {
      const pid = kPersona ? numero(i.fields, `${kPersona}LookupId`) : null
      return { id: i.id, serie: valor(mov, i, M.serie), persona: pid ? o.personas.get(pid)?.nombre ?? `Usuario ${pid}` : '' }
    })
  const porMigrar = filas.filter((f) => f.estado === 'MIGRAR')
  return {
    filas, huerfanos,
    resumen: {
      migrar: porMigrar.length,
      yaMigrados: filas.filter((f) => f.estado === 'YA MIGRADO').length,
      errores: filas.filter((f) => f.estado === 'ERROR').length,
      cartas: porMigrar.reduce((s, f) => s + f.cartas.length, 0),
      faltaResponsiva: porMigrar.filter((f) => f.faltaResponsiva).length,
      pines: porMigrar.filter((f) => f.pinPendiente).length,
    },
  }
}

// ───────── Ejecución ─────────
export interface Resultado { origenId: number; folio?: string; ok: boolean; error?: string; avisos: string[] }

async function migrarFila(f: Fila, o: Origen, realizoId: number): Promise<Resultado> {
  const avisos: string[] = []
  const id = await crearActivo({
    ...aCampos({ ...f.datos, fechaCompra: f.datos.fechaCompra }),
    ...(f.persona ? { PERSONA_ASIGNADALookupId: String(f.persona.id), FECHA_ASIGNACION: f.fechaAsignacion } : {}),
  })
  const fol = folio(f.tipo?.prefijoFolio || 'ACT', id)
  try {
    return await completarFila(f, o, realizoId, id, fol, avisos)
  } catch (e) {
    // El activo ya existe (con ID_ORIGEN): no se vuelve a migrar; hay que completar a mano.
    throw new Error(`Activo ${fol} creado, pero falló después: ${e instanceof Error ? e.message : e}. Revísalo a mano.`)
  }
}

async function completarFila(f: Fila, o: Origen, realizoId: number, id: number, fol: string, avisos: string[]): Promise<Resultado> {
  await actualizarActivo(id, { Title: fol })

  const mov = async (p: MovPlan, cartaId?: number) => {
    const m = await crearMovimiento({
      activoId: id, tipo: p.tipo, personaId: p.personaId, estatusAnterior: p.anterior, estatusNuevo: p.nuevo,
      condicion: null, cartaId: cartaId ?? null, fecha: p.fecha, realizoId, comentarios: p.comentarios,
    })
    await ponerFolioMovimiento(m.id, folio('MOV', m.id, Number(p.fecha.slice(0, 4)) || anio()))
  }
  await mov({ tipo: 'ALTA INVENTARIO', fecha: f.creado, personaId: null, anterior: null, nuevo: 'DISPONIBLE', comentarios: `MIGRADO ${o.catalogo.titulo} #${f.origenId}` })

  // Cartas con sus escaneos (adjuntos de la lista anterior)
  const cartaDe = new Map<number, number>()
  for (const c of f.cartas) {
    const persona = o.personas.get(c.personaId)
    const item = await crearCarta({
      PERSONALookupId: String(c.personaId), NOMBRE_RECIBE: persona?.nombre ?? `Usuario ${c.personaId}`,
      ACTIVOLookupId: String(id), EMPRESALookupId: String(f.datos.empresaId), ESTATUS: c.estatus,
      FECHA_ENTREGA: c.fechaEntrega, FECHA_LIBERACION: c.liberacion, MIGRADA: true,
      MONTO_PAGARE: f.datos.valorReposicion ?? f.datos.precioCompra,
    })
    const folCarta = folio('CR', item.id, Number((c.fechaEntrega ?? '').slice(0, 4)) || anio())
    await actualizarCarta(item.id, { Title: folCarta })
    cartaDe.set(c.origenId, item.id)
    try {
      const adjuntos = await adjuntosDeItem(o.movimientos.titulo, c.origenId)
      let primero: string | undefined
      for (const a of adjuntos) {
        const blob = await descargarAdjunto(a)
        const empresa = o.empresas.find((e) => e.id === f.datos.empresaId)?.nombre ?? 'SIN_EMPRESA'
        const ruta = `${nombreSeguro(empresa)}/MIGRACION/${nombreSeguro(persona?.nombre ?? String(c.personaId))}/${folCarta}_${a.nombre}`
        const s = await subirArchivo('EXPEDIENTES', ruta, blob)
        await etiquetarArchivo('EXPEDIENTES', s.id, { TIPO_DOCUMENTO: 'CARTA FIRMADA', FOLIO_REF: folCarta })
        primero ??= s.webUrl
      }
      if (primero) await fijarEnlace('CARTAS_RESPONSIVAS', item.id, 'ESCANEO_FIRMADO', primero, `Escaneo ${folCarta}`)
    } catch (e) {
      avisos.push(`Carta ${folCarta}: no se copiaron los adjuntos (${e instanceof Error ? e.message : e})`)
    }
  }

  // Historial (la asignación vigente queda ligada a su carta)
  const origenDe = (p: MovPlan) => Number(/#(\d+)/.exec(p.comentarios)?.[1])
  for (const p of f.movimientos) await mov(p, p.tipo === 'ASIGNACION' ? cartaDe.get(origenDe(p)) : undefined)

  await registrarBitacora('ACTIVO', fol, 'MIGRAR', usuarioActual().correo, {
    origen: `${o.catalogo.titulo}#${f.origenId}`, movimientos: f.movimientos.length, cartas: f.cartas.length,
  })
  return { origenId: f.origenId, folio: fol, ok: true, avisos }
}

export async function ejecutar(o: Origen, vista: Vista, progreso: (hechos: number, total: number) => void): Promise<Resultado[]> {
  exigir('migracion')
  const realizo = await asegurarUsuario(usuarioActual().correo)
  const pendientes = vista.filas.filter((f) => f.estado === 'MIGRAR' && !o.yaMigrados.has(String(f.origenId)))
  const resultados: Resultado[] = []
  let hechos = 0
  for (const f of pendientes) {
    try {
      const r = await migrarFila(f, o, realizo.id)
      o.yaMigrados.add(String(f.origenId))
      resultados.push(r)
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e)
      log.error('migracion.fila', { origen: f.origenId, error })
      resultados.push({ origenId: f.origenId, ok: false, error, avisos: [] })
    }
    progreso(++hechos, pendientes.length)
  }
  await registrarBitacora('CONFIG', 'MIGRACION', 'EJECUTAR', usuarioActual().correo, {
    total: pendientes.length, ok: resultados.filter((r) => r.ok).length,
  })
  return resultados
}

// ───────── Exportar vista previa / resultados para revisión ─────────
export async function exportarVista(o: Origen, v: Vista, resultados?: Resultado[]) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  const res = new Map((resultados ?? []).map((r) => [r.origenId, r]))
  const ws = wb.addWorksheet('Vista previa', { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = [
    { header: 'ID origen', width: 10 }, { header: 'Estado', width: 13 }, { header: 'Tipo', width: 16 },
    { header: 'Marca', width: 12 }, { header: 'Modelo', width: 20 }, { header: 'Serie', width: 16 }, { header: 'IMEI', width: 17 },
    { header: 'Estatus final', width: 14 }, { header: 'Asignado a', width: 28 }, { header: 'Empresa', width: 14 },
    { header: 'Movimientos', width: 11 }, { header: 'Cartas', width: 8 }, { header: 'Falta responsiva', width: 10 },
    { header: 'PIN pendiente', width: 10 }, { header: 'Errores', width: 40 }, { header: 'Avisos', width: 40 },
    { header: 'Folio creado', width: 14 }, { header: 'Resultado', width: 40 },
  ]
  for (const f of v.filas) {
    const r = res.get(f.origenId)
    ws.addRow([f.origenId, f.estado, f.tipo?.clave ?? '', f.datos.marca, f.datos.modelo, f.datos.numeroSerie, f.datos.imei,
      f.datos.estatus, f.persona?.nombre ?? '', o.empresas.find((e) => e.id === f.datos.empresaId)?.nombre ?? '',
      f.movimientos.length + 1, f.cartas.length, f.faltaResponsiva ? 'SI' : '', f.pinPendiente ? 'SI' : '',
      f.errores.join(' | '), f.avisos.join(' | '), r?.folio ?? '', r ? (r.ok ? ['OK', ...r.avisos].join(' | ') : r.error ?? '') : ''])
  }
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA8261F' } }
  ws.autoFilter = { from: 'A1', to: 'R1' }
  const h = wb.addWorksheet('Sin activo')
  h.columns = [{ header: `ID en ${o.movimientos.titulo}`, width: 14 }, { header: 'Serie', width: 18 }, { header: 'Persona', width: 30 }]
  v.huerfanos.forEach((x) => h.addRow([x.id, x.serie, x.persona]))
  h.getRow(1).font = { bold: true }
  const buf = await wb.xlsx.writeBuffer()
  descargarBlob(new Blob([buf]), `Migracion_${resultados ? 'resultados' : 'vista_previa'}_${new Date().toISOString().slice(0, 10)}.xlsx`)
}
