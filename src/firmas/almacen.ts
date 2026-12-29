// Dónde se guardan las plantillas personalizadas: SharePoint (app) o el navegador (versión local).
import type { Plantilla } from './modelo'

export interface ArchivosPlantilla {
  fondo?: Blob
  fuentes: { archivo: string; blob: Blob }[]
}

export interface Almacen {
  /** Texto para la interfaz, p. ej. "SharePoint (PLANTILLAS/firmas)" */
  etiqueta: string
  listar(): Promise<{ plantillas: Plantilla[]; aviso?: string }>
  guardar(p: Plantilla, archivos: ArchivosPlantilla): Promise<void>
  eliminar(p: Plantilla): Promise<void>
}

/** Junta el fondo y las fuentes de una plantilla (los que se subieron o los que ya tenía). */
export async function reunirArchivos(p: Plantilla, archivos: ArchivosPlantilla) {
  const fondo = archivos.fondo ?? await (await fetch(p.fondoUrl ?? p.fondo)).blob()
  const fuentes: { archivo: string; blob: Blob }[] = []
  for (const f of p.fuentes) {
    const b = archivos.fuentes.find((x) => x.archivo === f.archivo)?.blob ?? (f.url ? await (await fetch(f.url)).blob() : null)
    if (b) fuentes.push({ archivo: f.archivo, blob: b })
  }
  return { fondo, fuentes }
}

/** Plantilla lista para guardarse como JSON (sin URLs temporales). */
export function aJson(p: Plantilla, origen: Plantilla['origen']): Plantilla {
  const { fondoUrl: _f, ...resto } = p
  void _f
  return { ...resto, origen, fuentes: p.fuentes.map(({ nombre, archivo }) => ({ nombre, archivo })) }
}
