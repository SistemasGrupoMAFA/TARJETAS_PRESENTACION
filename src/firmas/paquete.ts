// Exportar e importar una plantilla como archivo .zip (plantilla.json + fondo + fuentes/).
import { zipSync, unzipSync, strFromU8, strToU8 } from 'fflate'
import { reunirArchivos, aJson, type ArchivosPlantilla } from './almacen'
import { nuevoId, type Plantilla } from './modelo'
import { descargarBlob } from '../services/descargas'

export async function exportarPlantilla(p: Plantilla) {
  const { fondo, fuentes } = await reunirArchivos(p, { fuentes: [] })
  const json = aJson({ ...p, fondo: p.fondo.split('/').pop() ?? 'fondo.png' }, 'local')
  const archivos: Record<string, Uint8Array> = {
    'plantilla.json': strToU8(JSON.stringify(json, null, 2)),
    [json.fondo]: new Uint8Array(await fondo.arrayBuffer()),
  }
  for (const f of fuentes) archivos[`fuentes/${f.archivo}`] = new Uint8Array(await f.blob.arrayBuffer())
  descargarBlob(new Blob([zipSync(archivos, { level: 0 }) as BlobPart], { type: 'application/zip' }), `Plantilla_firma_${p.id || 'mafa'}.zip`)
}

/** Lee un .zip exportado. Devuelve la plantilla (con URLs temporales) y sus archivos para guardarla. */
export async function importarPlantilla(archivo: File, existentes: string[]): Promise<{ plantilla: Plantilla; archivos: ArchivosPlantilla }> {
  let zip: Record<string, Uint8Array>
  try { zip = unzipSync(new Uint8Array(await archivo.arrayBuffer())) } catch { throw new Error('El archivo no es una plantilla exportada (.zip)') }
  const clave = Object.keys(zip).find((k) => k.endsWith('plantilla.json'))
  if (!clave) throw new Error('El .zip no contiene plantilla.json')
  const base = clave.slice(0, -'plantilla.json'.length)
  const p = JSON.parse(strFromU8(zip[clave])) as Plantilla
  if (p.version !== 1 || !Array.isArray(p.elementos) || !zip[base + p.fondo]) throw new Error('La plantilla está incompleta o es de otra versión')
  const tipo = /\.jpe?g$/i.test(p.fondo) ? 'image/jpeg' : 'image/png'
  const fondo = new Blob([zip[base + p.fondo] as BlobPart], { type: tipo })
  const fuentes = p.fuentes.filter((f) => zip[`${base}fuentes/${f.archivo}`]).map((f) => ({ archivo: f.archivo, blob: new Blob([zip[`${base}fuentes/${f.archivo}`] as BlobPart]) }))
  const repetida = !p.id || existentes.includes(p.id)
  const id = repetida ? `${p.id || 'plantilla'}-${nuevoId().slice(0, 4)}` : p.id
  const plantilla: Plantilla = {
    ...p, id, origen: 'local', nombre: repetida ? `${p.nombre} (importada)` : p.nombre, fondoUrl: URL.createObjectURL(fondo),
    fuentes: p.fuentes.map((f) => ({ ...f, url: fuentes.find((x) => x.archivo === f.archivo) ? URL.createObjectURL(fuentes.find((x) => x.archivo === f.archivo)!.blob) : undefined })),
  }
  return { plantilla, archivos: { fondo, fuentes } }
}
