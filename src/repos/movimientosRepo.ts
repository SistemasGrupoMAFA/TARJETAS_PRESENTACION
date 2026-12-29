import { listarItems, crearItem, actualizarItem, txt, busquedaId, fecha, type Campos, type Item, folioTemporal } from './comun'
import { usuariosSitio } from './usuariosRepo'
import type { Movimiento, PersonaRef } from './modelos'
import type { EstatusActivo, Condicion, TipoMovimiento } from '../utils/estatus'

export const L_MOVIMIENTOS = 'MOVIMIENTOS_ACTIVOS'

function aMov(i: Item, p: Map<number, PersonaRef>): Movimiento {
  const c = i.fields
  const per = (k: string) => { const id = busquedaId(c, k); return id == null ? null : p.get(id) ?? { id, nombre: `Usuario ${id}`, correo: '' } }
  return {
    id: i.id,
    folio: txt(c, 'Title'),
    activoId: busquedaId(c, 'ACTIVO') ?? 0,
    tipo: txt(c, 'TIPO_MOVIMIENTO') as TipoMovimiento,
    persona: per('PERSONA'),
    estatusAnterior: txt(c, 'ESTATUS_ANTERIOR') as EstatusActivo | '',
    estatusNuevo: txt(c, 'ESTATUS_NUEVO') as EstatusActivo | '',
    condicion: txt(c, 'CONDICION') as Condicion | '',
    cartaId: busquedaId(c, 'CARTA'),
    fecha: fecha(c, 'FECHA') ?? i.createdDateTime,
    realizo: per('REALIZO'),
    comentarios: txt(c, 'COMENTARIOS'),
  }
}

export interface NuevoMovimiento {
  activoId: number
  tipo: TipoMovimiento
  personaId: number | null
  estatusAnterior: EstatusActivo | null
  estatusNuevo: EstatusActivo | null
  condicion: Condicion | null
  cartaId?: number | null
  fecha: string
  realizoId: number | null
  comentarios: string
}

export async function crearMovimiento(m: NuevoMovimiento): Promise<Item> {
  const campos: Campos = {
    Title: folioTemporal(),
    ACTIVOLookupId: String(m.activoId),
    TIPO_MOVIMIENTO: m.tipo,
    PERSONALookupId: m.personaId == null ? null : String(m.personaId),
    ESTATUS_ANTERIOR: m.estatusAnterior,
    ESTATUS_NUEVO: m.estatusNuevo,
    CONDICION: m.condicion,
    CARTALookupId: m.cartaId == null ? null : String(m.cartaId),
    FECHA: m.fecha,
    REALIZOLookupId: m.realizoId == null ? null : String(m.realizoId),
    COMENTARIOS: m.comentarios || null,
  }
  return crearItem(L_MOVIMIENTOS, campos)
}

export async function ponerFolioMovimiento(id: number, folio: string) { await actualizarItem(L_MOVIMIENTOS, id, { Title: folio }) }

export async function movimientosDeActivo(activoId: number): Promise<Movimiento[]> {
  const [items, p] = await Promise.all([
    listarItems(L_MOVIMIENTOS, { filtro: `fields/ACTIVOLookupId eq ${activoId}`, respaldo: (c) => busquedaId(c, 'ACTIVO') === activoId }),
    usuariosSitio().catch(() => new Map<number, PersonaRef>()),
  ])
  return items.map((i) => aMov(i, p)).sort((a, b) => b.fecha.localeCompare(a.fecha))
}

export async function movimientosEntre(desdeIso: string, hastaIso: string): Promise<Movimiento[]> {
  const [items, p] = await Promise.all([
    listarItems(L_MOVIMIENTOS, {
      filtro: `fields/FECHA ge '${desdeIso}' and fields/FECHA le '${hastaIso}'`,
      respaldo: (c) => { const f = txt(c, 'FECHA'); return f >= desdeIso && f <= hastaIso },
    }),
    usuariosSitio().catch(() => new Map<number, PersonaRef>()),
  ])
  return items.map((i) => aMov(i, p)).sort((a, b) => b.fecha.localeCompare(a.fecha))
}
