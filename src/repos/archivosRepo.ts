// Archivos en bibliotecas (EXPEDIENTES, EVIDENCIAS) y datos adjuntos de listas anteriores.
import { graph, idDrive } from '../services/graph'
import { sp, literal } from '../services/sharepoint'

const SIMPLE = 4 * 1024 * 1024
const BLOQUE = 32 * 320 * 1024 // 10 MiB, múltiplo de 320 KiB

export interface ArchivoSubido { id: string; webUrl: string; nombre: string }

/** Sube un archivo a una biblioteca; crea las carpetas de la ruta. Reemplaza si ya existe. */
export async function subirArchivo(biblioteca: string, ruta: string, contenido: Blob): Promise<ArchivoSubido> {
  const d = await idDrive(biblioteca)
  const r = ruta.split('/').map(encodeURIComponent).join('/')
  let item: { id: string; webUrl: string; name: string }
  if (contenido.size <= SIMPLE) {
    item = await graph(`/drives/${d}/root:/${r}:/content`, { method: 'PUT', body: contenido })
  } else {
    const ses = await graph<{ uploadUrl: string }>(`/drives/${d}/root:/${r}:/createUploadSession`, {
      method: 'POST', body: { item: { '@microsoft.graph.conflictBehavior': 'replace' } },
    })
    let res: Response | undefined
    for (let ini = 0; ini < contenido.size; ini += BLOQUE) {
      const fin = Math.min(ini + BLOQUE, contenido.size)
      res = await fetch(ses.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Range': `bytes ${ini}-${fin - 1}/${contenido.size}` },
        body: contenido.slice(ini, fin),
      })
      if (!res.ok && res.status !== 202) throw new Error(`Error al subir ${ruta}: ${res.status}`)
    }
    item = await res!.json()
  }
  return { id: item.id, webUrl: item.webUrl, nombre: item.name }
}

/** Columnas de la biblioteca para un archivo ya subido. */
export async function etiquetarArchivo(biblioteca: string, itemId: string, campos: Record<string, unknown>) {
  const d = await idDrive(biblioteca)
  await graph(`/drives/${d}/items/${itemId}/listItem/fields`, { method: 'PATCH', body: campos })
}

export interface Adjunto { nombre: string; rutaServidor: string }

export async function adjuntosDeItem(lista: string, id: number): Promise<Adjunto[]> {
  const r = await sp<{ value: { FileName: string; ServerRelativeUrl: string }[] }>(
    `/web/lists/getbytitle('${literal(lista)}')/items(${id})/AttachmentFiles`)
  return r.value.map((a) => ({ nombre: a.FileName, rutaServidor: a.ServerRelativeUrl }))
}

export function descargarAdjunto(a: Adjunto): Promise<Blob> {
  return sp<Blob>(`/web/GetFileByServerRelativePath(decodedurl='${literal(a.rutaServidor)}')/$value`, { como: 'blob' })
}

export interface Hijo { id: string; nombre: string; carpeta: boolean }

/** Contenido de una carpeta de la biblioteca ([] si no existe). */
export async function listarCarpeta(biblioteca: string, ruta: string): Promise<Hijo[]> {
  const d = await idDrive(biblioteca)
  const r = ruta.split('/').map(encodeURIComponent).join('/')
  try {
    const j = await graph<{ value: { id: string; name: string; folder?: unknown }[] }>(`/drives/${d}/root:/${r}:/children?$select=id,name,folder&$top=999`)
    return j.value.map((x) => ({ id: x.id, nombre: x.name, carpeta: !!x.folder }))
  } catch (e) {
    if ((e as { status?: number }).status === 404) return []
    throw e
  }
}

export async function descargarArchivo(biblioteca: string, ruta: string): Promise<Blob> {
  const d = await idDrive(biblioteca)
  const r = ruta.split('/').map(encodeURIComponent).join('/')
  const res = await graph<Response>(`/drives/${d}/root:/${r}:/content`, { raw: true })
  return res.blob()
}

export async function eliminarRuta(biblioteca: string, ruta: string): Promise<void> {
  const d = await idDrive(biblioteca)
  const r = ruta.split('/').map(encodeURIComponent).join('/')
  await graph(`/drives/${d}/root:/${r}`, { method: 'DELETE' })
}
