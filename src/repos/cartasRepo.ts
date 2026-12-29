import { listarItems, crearItem, actualizarItem, txt, busquedaId, bool, fecha, type Campos, folioTemporal } from './comun'
import type { Carta } from './modelos'

export const L_CARTAS = 'CARTAS_RESPONSIVAS'

export async function cartasDeActivo(activoId: number): Promise<Carta[]> {
  const items = await listarItems(L_CARTAS, { filtro: `fields/ACTIVOLookupId eq ${activoId}`, respaldo: (c) => busquedaId(c, 'ACTIVO') === activoId })
  return items.map(({ id, fields: c }) => ({
    id,
    folio: txt(c, 'Title'),
    personaId: busquedaId(c, 'PERSONA'),
    nombreRecibe: txt(c, 'NOMBRE_RECIBE'),
    activoId,
    estatus: txt(c, 'ESTATUS'),
    fechaEntrega: fecha(c, 'FECHA_ENTREGA'),
    escaneoFirmado: (c.ESCANEO_FIRMADO as { Url?: string } | undefined)?.Url ?? '',
    pdfGenerado: (c.PDF_GENERADO as { Url?: string } | undefined)?.Url ?? '',
    migrada: bool(c, 'MIGRADA'),
  }))
}

export async function crearCarta(campos: Campos) { return crearItem(L_CARTAS, { Title: folioTemporal(), ...campos }) }
export async function actualizarCarta(id: number, campos: Campos) { await actualizarItem(L_CARTAS, id, campos) }
