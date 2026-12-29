// Reportes de inventario en Excel. exceljs se carga con import() diferido.
import type { Worksheet, Workbook } from 'exceljs'
import { exigir } from './sesion'
import { descargarBlob } from './descargas'
import { listarActivos } from '../repos/activosRepo'
import { listarTipos, listarEmpresas } from '../repos/catalogosRepo'
import { movimientosEntre } from '../repos/movimientosRepo'
import type { Activo } from '../repos/modelos'
import { ESTATUS_ACTIVO } from '../utils/estatus'
import { hoyIso, fechaAGuardar } from '../utils/fechas'

const ROJO = 'FFA8261F'
const FUENTE = 'Arial'

interface Columna { titulo: string; ancho: number; formato?: string }

function hoja(wb: Workbook, nombre: string, titulo: string, columnas: Columna[], filas: unknown[][]): Worksheet {
  const ws = wb.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 3 }] })
  ws.getCell('A1').value = titulo
  ws.getCell('A1').font = { name: FUENTE, size: 14, bold: true, color: { argb: ROJO } }
  ws.getCell('A2').value = `Generado: ${new Date().toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })}`
  ws.getCell('A2').font = { name: FUENTE, size: 9, italic: true, color: { argb: 'FF7F7F7F' } }
  const enc = ws.getRow(3)
  columnas.forEach((c, i) => {
    const cel = enc.getCell(i + 1)
    cel.value = c.titulo
    cel.font = { name: FUENTE, bold: true, color: { argb: 'FFFFFFFF' } }
    cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ROJO } }
    cel.alignment = { vertical: 'middle', wrapText: true }
    ws.getColumn(i + 1).width = c.ancho
    if (c.formato) ws.getColumn(i + 1).numFmt = c.formato
  })
  enc.height = 30
  filas.forEach((f) => { const r = ws.addRow(f); r.font = { name: FUENTE, size: 10 } })
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: columnas.length } }
  return ws
}

const aFecha = (iso?: string | null) => (iso ? new Date(iso) : null)
const MONEDA = '"$"#,##0.00'
const FECHA = 'dd/mm/yyyy'

async function libro() {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Altas y Activos · Grupo MAFA'
  return wb
}

async function guardar(wb: Workbook, nombre: string) {
  const buf = await wb.xlsx.writeBuffer()
  descargarBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${nombre}_${hoyIso()}.xlsx`)
}

async function nombres() {
  const [tipos, empresas] = await Promise.all([listarTipos(), listarEmpresas()])
  return {
    tipo: (id: number | null) => tipos.find((t) => t.id === id)?.clave ?? '',
    empresa: (id: number | null) => empresas.find((e) => e.id === id)?.nombre ?? '',
  }
}

/** Inventario completo (o la selección filtrada en pantalla). */
export async function reporteInventario(activos?: Activo[]) {
  exigir('reportes')
  const lista = activos ?? await listarActivos()
  const n = await nombres()
  const wb = await libro()
  hoja(wb, 'Inventario', `Inventario de activos (${lista.length})`, [
    { titulo: 'Folio', ancho: 13 }, { titulo: 'Tipo', ancho: 16 }, { titulo: 'Marca', ancho: 12 }, { titulo: 'Modelo', ancho: 20 },
    { titulo: 'Serie', ancho: 16 }, { titulo: 'Estatus', ancho: 15 }, { titulo: 'Condición', ancho: 12 },
    { titulo: 'Empresa', ancho: 14 }, { titulo: 'Asignado a', ancho: 28 }, { titulo: 'Correo', ancho: 30 },
    { titulo: 'Fecha asignación', ancho: 13, formato: FECHA }, { titulo: 'Procesador', ancho: 24 }, { titulo: 'RAM', ancho: 8 },
    { titulo: 'Almacenamiento', ancho: 14 }, { titulo: 'GPU', ancho: 22 }, { titulo: 'Sistema operativo', ancho: 24 },
    { titulo: 'MAC', ancho: 18 }, { titulo: 'Teléfono', ancho: 13 }, { titulo: 'Compañía', ancho: 11 }, { titulo: 'ICCID', ancho: 22 },
    { titulo: 'IMEI', ancho: 17 }, { titulo: 'IMEI 2', ancho: 17 }, { titulo: 'Accesorios', ancho: 16 },
    { titulo: 'Precio compra', ancho: 14, formato: MONEDA }, { titulo: 'Valor reposición', ancho: 14, formato: MONEDA },
    { titulo: 'Fecha compra', ancho: 12, formato: FECHA }, { titulo: 'Factura', ancho: 14 }, { titulo: 'PIN registrado', ancho: 10 },
    { titulo: 'Comentarios', ancho: 30 },
  ], lista.map((a) => [
    a.folio, n.tipo(a.tipoId), a.marca, a.modelo, a.numeroSerie, a.estatus, a.condicion, n.empresa(a.empresaId),
    a.personaAsignada?.nombre ?? '', a.personaAsignada?.correo ?? '', aFecha(a.fechaAsignacion), a.procesador, a.ram,
    a.almacenamiento, a.gpu, a.sistemaOperativo, a.macAddress, a.numeroTelefono, a.companiaTelefonica, a.iccid, a.imei,
    a.imei2, a.accesorios, a.precioCompra, a.valorReposicion, aFecha(a.fechaCompra), a.factura, a.tienePin ? 'SI' : 'NO', a.comentarios,
  ]))
  await guardar(wb, 'Inventario')
}

/** Conteos por tipo y por empresa contra estatus, con totales por fórmula. */
export async function reporteResumen() {
  exigir('reportes')
  const [lista, n] = await Promise.all([listarActivos(), nombres()])
  const wb = await libro()
  const tabla = (nombre: string, titulo: string, clave: (a: Activo) => string) => {
    const grupos = [...new Set(lista.map(clave))].sort()
    const cols: Columna[] = [{ titulo: nombre, ancho: 22 }, ...ESTATUS_ACTIVO.map((e) => ({ titulo: e, ancho: 12 })), { titulo: 'TOTAL', ancho: 10 }]
    const ultima = String.fromCharCode(65 + ESTATUS_ACTIVO.length) // columna del último estatus
    const filas = grupos.map((g, i) => {
      const r = 4 + i
      return [g || '(sin dato)', ...ESTATUS_ACTIVO.map((e) => lista.filter((a) => clave(a) === g && a.estatus === e).length),
        { formula: `SUM(B${r}:${ultima}${r})` }]
    })
    const ws = hoja(wb, nombre, titulo, cols, filas)
    const fin = 3 + grupos.length
    const tot = ws.addRow(['TOTAL', ...cols.slice(1).map((_, i) => {
      const c = String.fromCharCode(66 + i)
      return { formula: `SUM(${c}4:${c}${fin})` }
    })])
    tot.font = { name: FUENTE, bold: true }
  }
  tabla('Por tipo', 'Activos por tipo y estatus', (a) => n.tipo(a.tipoId))
  tabla('Por empresa', 'Activos por empresa y estatus', (a) => n.empresa(a.empresaId))
  await guardar(wb, 'Resumen_inventario')
}

/** Equipo asignado agrupado por persona. */
export async function reporteAsignaciones() {
  exigir('reportes')
  const [lista, n] = await Promise.all([listarActivos(), nombres()])
  const asignados = lista.filter((a) => a.personaAsignada)
    .sort((a, b) => (a.personaAsignada!.nombre.localeCompare(b.personaAsignada!.nombre)) || a.folio.localeCompare(b.folio))
  const wb = await libro()
  hoja(wb, 'Asignaciones', `Equipo asignado por persona (${asignados.length})`, [
    { titulo: 'Persona', ancho: 30 }, { titulo: 'Correo', ancho: 32 }, { titulo: 'Folio', ancho: 13 }, { titulo: 'Tipo', ancho: 16 },
    { titulo: 'Marca', ancho: 12 }, { titulo: 'Modelo', ancho: 20 }, { titulo: 'Serie / IMEI', ancho: 18 }, { titulo: 'Teléfono', ancho: 13 },
    { titulo: 'Estatus', ancho: 14 }, { titulo: 'Fecha asignación', ancho: 13, formato: FECHA },
    { titulo: 'Valor reposición', ancho: 14, formato: MONEDA },
  ], asignados.map((a) => [
    a.personaAsignada!.nombre, a.personaAsignada!.correo, a.folio, n.tipo(a.tipoId), a.marca, a.modelo,
    a.numeroSerie || a.imei, a.numeroTelefono, a.estatus, aFecha(a.fechaAsignacion), a.valorReposicion,
  ]))
  await guardar(wb, 'Asignaciones')
}

/** Movimientos entre dos fechas (AAAA-MM-DD, inclusivas). */
export async function reporteMovimientos(desde: string, hasta: string) {
  exigir('reportes')
  const desdeIso = `${desde}T00:00:00Z`
  const hastaIso = new Date(new Date(fechaAGuardar(hasta)!).getTime() + 18 * 3600e3).toISOString()
  const [movs, activos, n] = await Promise.all([movimientosEntre(desdeIso, hastaIso), listarActivos(), nombres()])
  const porId = new Map(activos.map((a) => [a.id, a]))
  const wb = await libro()
  hoja(wb, 'Movimientos', `Movimientos del ${desde} al ${hasta} (${movs.length})`, [
    { titulo: 'Folio', ancho: 17 }, { titulo: 'Fecha', ancho: 12, formato: FECHA }, { titulo: 'Movimiento', ancho: 22 },
    { titulo: 'Activo', ancho: 13 }, { titulo: 'Tipo', ancho: 16 }, { titulo: 'Marca / modelo', ancho: 26 },
    { titulo: 'Persona', ancho: 28 }, { titulo: 'De', ancho: 14 }, { titulo: 'A', ancho: 14 }, { titulo: 'Condición', ancho: 12 },
    { titulo: 'Realizó', ancho: 26 }, { titulo: 'Comentarios', ancho: 36 },
  ], movs.map((m) => {
    const a = porId.get(m.activoId)
    return [m.folio, aFecha(m.fecha), m.tipo, a?.folio ?? m.activoId, n.tipo(a?.tipoId ?? null),
      a ? `${a.marca} ${a.modelo}` : '', m.persona?.nombre ?? '', m.estatusAnterior, m.estatusNuevo, m.condicion,
      m.realizo?.nombre ?? '', m.comentarios]
  }))
  await guardar(wb, 'Movimientos')
}
