// Plantillas guardadas en este navegador (IndexedDB). Para la versión local sin SharePoint.
import { PLANTILLA_MAFA, type Plantilla } from './modelo'
import { reunirArchivos, aJson, type Almacen, type ArchivosPlantilla } from './almacen'

interface Registro { id: string; plantilla: Plantilla; fondo: Blob; fuentes: { archivo: string; blob: Blob }[] }

const BD = 'firmas-mafa'
const TABLA = 'plantillas'

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    const r = indexedDB.open(BD, 1)
    r.onupgradeneeded = () => { r.result.createObjectStore(TABLA, { keyPath: 'id' }) }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => mal(r.error ?? new Error('No se pudo abrir el almacenamiento del navegador'))
  })
}

async function tx<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir()
  return new Promise((ok, mal) => {
    const req = f(db.transaction(TABLA, modo).objectStore(TABLA))
    req.onsuccess = () => ok(req.result)
    req.onerror = () => mal(req.error)
  })
}

export const almacenLocal: Almacen = {
  etiqueta: 'este navegador (usa Exportar para respaldarla o llevarla a otra computadora)',

  async listar() {
    const plantillas: Plantilla[] = [PLANTILLA_MAFA]
    try {
      const regs = await tx<Registro[]>('readonly', (s) => s.getAll() as IDBRequest<Registro[]>)
      for (const r of regs.sort((a, b) => a.plantilla.nombre.localeCompare(b.plantilla.nombre))) {
        const p: Plantilla = { ...r.plantilla, origen: 'local', fondoUrl: URL.createObjectURL(r.fondo) }
        p.fuentes = p.fuentes.map((f) => {
          const b = r.fuentes.find((x) => x.archivo === f.archivo)?.blob
          return { ...f, url: b ? URL.createObjectURL(b) : undefined }
        })
        plantillas.push(p)
      }
      return { plantillas }
    } catch (e) {
      return { plantillas, aviso: `Este navegador no permite guardar plantillas (${e instanceof Error ? e.message : e}). Usa Exportar/Importar.` }
    }
  },

  async guardar(p: Plantilla, archivos: ArchivosPlantilla) {
    const { fondo, fuentes } = await reunirArchivos(p, archivos)
    await tx('readwrite', (s) => s.put({ id: p.id, plantilla: aJson(p, 'local'), fondo, fuentes } satisfies Registro))
  },

  async eliminar(p: Plantilla) {
    if (p.origen === 'integrada') throw new Error('La plantilla integrada no se puede eliminar')
    await tx('readwrite', (s) => s.delete(p.id))
  },
}
