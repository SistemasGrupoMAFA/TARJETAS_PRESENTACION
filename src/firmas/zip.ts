import { zipSync } from 'fflate'
import { descargarBlob } from '../services/descargas'

/** Empaqueta archivos en un ZIP (PNG ya comprimido: sin recompresión). */
export async function descargarZip(nombre: string, archivos: { nombre: string; blob: Blob }[]) {
  const entrada: Record<string, Uint8Array> = {}
  for (const a of archivos) entrada[a.nombre] = new Uint8Array(await a.blob.arrayBuffer())
  const datos = zipSync(entrada, { level: 0 })
  descargarBlob(new Blob([datos as BlobPart], { type: 'application/zip' }), nombre)
}
