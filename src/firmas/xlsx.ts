// Lector mínimo de .xlsx (solo valores de celdas). Más tolerante que exceljs con archivos de
// otras herramientas (comentarios, dibujos, formatos raros): lee hojas, textos compartidos y valores.
import { unzipSync, strFromU8 } from 'fflate'

export interface Hoja { nombre: string; filas: string[][] }

const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml')
const hijos = (el: Element | Document, tag: string) => Array.from(el.getElementsByTagNameNS('*', tag))

function columna(ref: string): number {
  let n = 0
  for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export function leerXlsx(datos: ArrayBuffer): Hoja[] {
  let zip: Record<string, Uint8Array>
  try { zip = unzipSync(new Uint8Array(datos)) } catch { throw new Error('El archivo no es un Excel (.xlsx) válido') }
  const texto = (ruta: string) => (zip[ruta] ? strFromU8(zip[ruta]) : '')

  const compartidos = texto('xl/sharedStrings.xml')
    ? hijos(xml(texto('xl/sharedStrings.xml')), 'si').map((si) => hijos(si, 't').map((t) => t.textContent ?? '').join(''))
    : []

  const libro = xml(texto('xl/workbook.xml'))
  const rels = xml(texto('xl/_rels/workbook.xml.rels'))
  const destino = new Map(hijos(rels, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']))

  return hijos(libro, 'sheet').map((s) => {
    const rid = s.getAttribute('r:id') ?? s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
    let ruta = destino.get(rid) ?? ''
    ruta = ruta.startsWith('/') ? ruta.slice(1) : `xl/${ruta.replace(/^\.\//, '')}`
    const hoja = xml(texto(ruta))
    const filas: string[][] = []
    for (const row of hijos(hoja, 'row')) {
      const r = Number(row.getAttribute('r')) - 1
      const fila: string[] = []
      for (const c of hijos(row, 'c')) {
        const tipo = c.getAttribute('t')
        const v = hijos(c, 'v')[0]?.textContent ?? ''
        let val = ''
        if (tipo === 's') val = compartidos[Number(v)] ?? ''
        else if (tipo === 'inlineStr') val = hijos(c, 't').map((t) => t.textContent ?? '').join('')
        else if (tipo === 'b') val = v === '1' ? 'TRUE' : 'FALSE'
        else val = v
        fila[columna(c.getAttribute('r') ?? 'A1')] = val.trim()
      }
      filas[r] = Array.from(fila, (x) => x ?? '')
    }
    return { nombre: s.getAttribute('name') ?? '', filas: Array.from(filas, (x) => x ?? []) }
  })
}
