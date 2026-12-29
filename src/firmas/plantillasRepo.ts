// Plantillas de firma en SharePoint: la integrada (MAFA) y las guardadas en PLANTILLAS/firmas/<id>/
// (plantilla.json + imagen de fondo + fuentes/). Así el equipo comparte las plantillas personalizadas.
import { PLANTILLA_MAFA, type Plantilla } from './modelo'
import { reunirArchivos, aJson, type Almacen, type ArchivosPlantilla } from './almacen'
import { listarCarpeta, descargarArchivo, subirArchivo, etiquetarArchivo, eliminarRuta } from '../repos/archivosRepo'
import { exigir, usuarioActual } from '../services/sesion'
import { registrarBitacora } from '../repos/bitacoraRepo'
import { log } from '../services/log'

const BIBLIOTECA = 'PLANTILLAS'
const CARPETA = 'firmas'

export const almacenSharePoint: Almacen = {
  etiqueta: 'SharePoint (PLANTILLAS/firmas), para todo el equipo',

  async listar() {
    const plantillas: Plantilla[] = [PLANTILLA_MAFA]
    try {
      const carpetas = (await listarCarpeta(BIBLIOTECA, CARPETA)).filter((h) => h.carpeta)
      const leidas = await Promise.all(carpetas.map(async (c) => {
        try {
          const base = `${CARPETA}/${c.nombre}`
          const p = JSON.parse(await (await descargarArchivo(BIBLIOTECA, `${base}/plantilla.json`)).text()) as Plantilla
          p.origen = 'sharepoint'
          p.fondoUrl = URL.createObjectURL(await descargarArchivo(BIBLIOTECA, `${base}/${p.fondo}`))
          for (const f of p.fuentes) f.url = URL.createObjectURL(await descargarArchivo(BIBLIOTECA, `${base}/fuentes/${f.archivo}`))
          return p
        } catch (e) {
          log.aviso('firmas.plantilla', { carpeta: c.nombre, error: e instanceof Error ? e.message : String(e) })
          return null
        }
      }))
      plantillas.push(...leidas.filter((p): p is Plantilla => !!p).sort((a, b) => a.nombre.localeCompare(b.nombre)))
      return { plantillas }
    } catch (e) {
      return { plantillas, aviso: `No se pudieron leer las plantillas guardadas (${e instanceof Error ? e.message : e}). Solo está la integrada.` }
    }
  },

  async guardar(p: Plantilla, archivos: ArchivosPlantilla) {
    exigir('firmas')
    const base = `${CARPETA}/${p.id}`
    const { fondo, fuentes } = await reunirArchivos(p, archivos)
    await subirArchivo(BIBLIOTECA, `${base}/${p.fondo}`, fondo)
    for (const f of fuentes) await subirArchivo(BIBLIOTECA, `${base}/fuentes/${f.archivo}`, f.blob)
    const s = await subirArchivo(BIBLIOTECA, `${base}/plantilla.json`, new Blob([JSON.stringify(aJson(p, 'sharepoint'), null, 2)], { type: 'application/json' }))
    await etiquetarArchivo(BIBLIOTECA, s.id, { USO: 'FIRMA', VERSION: new Date().toISOString().slice(0, 10) }).catch(() => undefined)
    await registrarBitacora('CONFIG', `FIRMA:${p.id}`, 'GUARDAR PLANTILLA', usuarioActual().correo, { nombre: p.nombre, elementos: p.elementos.length })
  },

  async eliminar(p: Plantilla) {
    exigir('firmas')
    if (p.origen === 'integrada') throw new Error('La plantilla integrada no se puede eliminar')
    await eliminarRuta(BIBLIOTECA, `${CARPETA}/${p.id}`)
    await registrarBitacora('CONFIG', `FIRMA:${p.id}`, 'ELIMINAR PLANTILLA', usuarioActual().correo, { nombre: p.nombre })
  },
}
