import { crearItem } from './comun'
import { log } from '../services/log'

export type Entidad = 'ALTA' | 'BAJA' | 'ACTIVO' | 'CARTA' | 'INCIDENTE' | 'PROVISION' | 'CATALOGO' | 'LOTE' | 'CONFIG' | 'SECRETO'

/** Registra en BITACORA. Nunca detiene el flujo si falla (solo se anota en el log). */
export async function registrarBitacora(entidad: Entidad, folioRef: string, accion: string, usuarioCorreo: string, detalle?: unknown) {
  try {
    await crearItem('BITACORA', {
      Title: folioRef, ENTIDAD: entidad, ACCION: accion, USUARIO_CORREO: usuarioCorreo,
      DETALLE: detalle === undefined ? null : JSON.stringify(detalle).slice(0, 60000),
      ORIGEN: 'APP', FECHA: new Date().toISOString(),
    })
  } catch (e) {
    log.error('bitacora', { entidad, folioRef, accion, error: e instanceof Error ? e.message : String(e) })
  }
}
