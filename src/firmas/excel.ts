// Plantilla de Excel para cargar firmas en lote y lectura del archivo lleno.
import { CAMPOS, type Datos, type Campo } from './modelo'
import { descargarBlob } from '../services/descargas'
import { leerXlsx } from './xlsx'
import { sinEspeciales } from '../utils/texto'

const EJEMPLO = 'FILA DE EJEMPLO - BORRAR'
const ROJO = 'FFA8261F'

/** Genera la plantilla .xlsx (hoja FIRMAS + Instrucciones). */
export async function descargarPlantillaExcel() {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('FIRMAS', { views: [{ state: 'frozen', ySplit: 1 }] })
  const cols = [
    { h: 'NOMBRE *', w: 32, nota: 'Nombre como debe aparecer. Si viene en MAYÚSCULAS, la plantilla puede convertirlo a "Nombre Propio".' },
    { h: 'PUESTO', w: 38, nota: 'Puesto como debe aparecer.' },
    { h: 'TELEFONO_DIRECTO', w: 20, nota: '10 dígitos. Se muestra como D +52 442 123 4567. Vacío = no se muestra.' },
    { h: 'TELEFONO_MOVIL', w: 20, nota: '10 dígitos. Se muestra como M +52 442 123 4567. Vacío = no se muestra.' },
    { h: 'CORREO', w: 32, nota: 'Opcional. Solo aparece si la plantilla tiene el campo Correo.' },
    { h: 'EXTRA', w: 24, nota: 'Opcional. Texto libre para plantillas personalizadas (p. ej. una sede).' },
    { h: 'ARCHIVO', w: 28, nota: 'Opcional. Nombre del PNG. Vacío = Firma_<Nombre>.png' },
  ]
  cols.forEach((c, i) => {
    const cel = ws.getCell(1, i + 1)
    cel.value = c.h
    cel.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } }
    cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i === 0 ? 'FF6E1914' : ROJO } }
    cel.note = c.nota
    ws.getColumn(i + 1).width = c.w
    ws.getColumn(i + 1).numFmt = '@' // texto: no perder ceros ni dígitos
  })
  // Columna REVISION (calculada; la app la ignora al leer)
  const rev = ws.getCell(1, cols.length + 1)
  rev.value = 'REVISION'
  rev.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } }
  rev.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF595959' } }
  rev.note = 'Calculada. No editar.'
  ws.getColumn(cols.length + 1).width = 22
  for (let r = 2; r <= 501; r++) {
    ws.getCell(r, cols.length + 1).value = { formula: `IF(COUNTA(A${r}:G${r})=0,"",IF(A${r}="","Falta el nombre",IF(AND(C${r}<>"",LEN(SUBSTITUTE(C${r}," ",""))<>10),"Directo: revisar",IF(AND(D${r}<>"",LEN(SUBSTITUTE(D${r}," ",""))<>10),"Movil: revisar","OK"))))` }
  }
  const ej = ws.addRow(['ALBERTO LINARES', 'COORDINADOR DE CAPITAL HUMANO', '4425378885', '4426051710', 'alberto.linares@grupomafa.com', '', EJEMPLO])
  ej.font = { name: 'Arial', italic: true, color: { argb: 'FF7F7F7F' } }
  ej.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } }
  const ins = wb.addWorksheet('Instrucciones')
  ins.getColumn(1).width = 110
  ;[
    'Firmas de correo en lote · Grupo MAFA',
    '',
    '1. Llena una fila por persona en la hoja FIRMAS. Solo NOMBRE es obligatorio.',
    '2. Borra la fila gris de ejemplo (la app también la ignora).',
    '3. Teléfonos: 10 dígitos, con o sin espacios. Si falta uno, la firma lo omite y centra el otro.',
    '4. En la app: Firmas → elige la plantilla → Subir Excel → revisa la vista previa → Descargar ZIP.',
    '5. Puedes corregir cualquier dato en la tabla de la app antes de descargar.',
  ].forEach((t, i) => {
    const c = ins.getCell(i + 1, 1)
    c.value = t
    c.font = { name: 'Arial', size: i === 0 ? 14 : 11, bold: i === 0, color: { argb: i === 0 ? ROJO : 'FF000000' } }
  })
  const buf = await wb.xlsx.writeBuffer()
  descargarBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'Plantilla_firmas.xlsx')
}

/** Nombres de columna aceptados (además de los de la plantilla). */
const ALIAS: Record<string, Campo | 'archivo'> = {
  NOMBRE: 'nombre', NOMBRECOMPLETO: 'nombre', NUEVOUSUARIO: 'nombre',
  PUESTO: 'puesto', CARGO: 'puesto',
  TELEFONODIRECTO: 'telefonoDirecto', DIRECTO: 'telefonoDirecto', D: 'telefonoDirecto', TELEFONO: 'telefonoDirecto', OFICINA: 'telefonoDirecto',
  TELEFONOMOVIL: 'telefonoMovil', MOVIL: 'telefonoMovil', M: 'telefonoMovil', CELULAR: 'telefonoMovil',
  CORREO: 'correo', EMAIL: 'correo', CORREOCORPORATIVO: 'correo',
  EXTRA: 'extra', ARCHIVO: 'archivo',
}

export interface FilaExcel { fila: number; datos: Datos; errores: string[]; archivoFinal: string }

const vacio = (): Datos => ({ nombre: '', puesto: '', telefonoDirecto: '', telefonoMovil: '', correo: '', extra: '', archivo: '' })

/** Lee la primera hoja que tenga una columna NOMBRE (en las primeras 10 filas). */
export async function leerExcel(archivo: File): Promise<{ filas: FilaExcel[]; columnas: string[] }> {
  if (!/\.xlsx$/i.test(archivo.name)) throw new Error('Sube un archivo .xlsx (Excel). Si es .xls o .csv, guárdalo como .xlsx')
  const hojas = leerXlsx(await archivo.arrayBuffer())
  for (const hoja of hojas) {
    for (let r = 0; r < Math.min(10, hoja.filas.length); r++) {
      const mapa = new Map<number, Campo | 'archivo'>()
      ;(hoja.filas[r] ?? []).forEach((t, col) => {
        const k = sinEspeciales(t ?? '').replace(/[^A-Z]/g, '')
        if (ALIAS[k]) mapa.set(col, ALIAS[k])
      })
      if (![...mapa.values()].includes('nombre')) continue
      const filas: FilaExcel[] = []
      for (let i = r + 1; i < hoja.filas.length; i++) {
        const d = vacio()
        let algo = false
        for (const [col, k] of mapa) {
          const t = (hoja.filas[i]?.[col] ?? '').trim()
          if (t) { d[k] = t; algo = true }
        }
        if (!algo || d.archivo === EJEMPLO) continue
        filas.push({ fila: i + 1, datos: d, errores: [], archivoFinal: '' })
      }
      return { filas: validar(filas), columnas: [...new Set(mapa.values())] }
    }
  }
  throw new Error('No se encontró una columna NOMBRE en el archivo. Usa la plantilla de Excel.')
}

/** Valida y asigna nombres de archivo únicos. */
export function validar(filas: FilaExcel[]): FilaExcel[] {
  const usados = new Map<string, number>()
  return filas.map((f) => {
    const errores: string[] = []
    if (!f.datos.nombre.trim()) errores.push('Falta el nombre')
    for (const c of ['telefonoDirecto', 'telefonoMovil'] as const) {
      const dig = f.datos[c].replace(/\D/g, '')
      if (f.datos[c] && dig.length !== 10 && !(dig.length === 12 && dig.startsWith('52'))) {
        errores.push(`${CAMPOS.find((x) => x.clave === c)!.etiqueta}: no son 10 dígitos (se usará tal cual)`)
      }
    }
    const propio = sinEspeciales(f.datos.archivo.replace(/\.png$/i, ''), { mayusculas: false }).replace(/[\s/:]+/g, '_')
    let base = propio || (f.datos.nombre.trim() ? `Firma_${aNombreArchivo(f.datos.nombre)}` : `Firma_${f.fila}`)
    const n = usados.get(base) ?? 0
    usados.set(base, n + 1)
    if (n) base = `${base}_${n + 1}`
    return { ...f, errores, archivoFinal: `${base}.png` }
  })
}

const aNombreArchivo = (nombre: string) => sinEspeciales(nombre, { mayusculas: false })
  .split(' ').filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1).toLowerCase()).join('_')

