// Catálogos de estatus y transiciones del inventario (un solo lugar; nunca literales en pantallas).
import { ESTATUS } from '../esquema/esquemaListas.js'

export type EstatusActivo = 'DISPONIBLE' | 'RESERVADO' | 'ASIGNADO' | 'EN REPARACION' | 'EXTRAVIADO' | 'ROBADO' | 'BAJA'
export type TipoMovimiento = 'ALTA INVENTARIO' | 'RESERVA' | 'ASIGNACION' | 'DEVOLUCION' | 'ENVIO A REPARACION'
  | 'REGRESO DE REPARACION' | 'EXTRAVIO' | 'ROBO' | 'BAJA' | 'CAMBIO DE DATOS'
export type Condicion = 'NUEVO' | 'BUENO' | 'REGULAR' | 'DANADO' | 'NO FUNCIONA'

export const ESTATUS_ACTIVO = ESTATUS.activo as EstatusActivo[]
export const CONDICIONES = ESTATUS.condicion as Condicion[]
export const COMPANIAS = ESTATUS.compania as string[]
export const TIPOS_MOVIMIENTO = ESTATUS.movimiento as TipoMovimiento[]

export const COLOR_ESTATUS: Record<EstatusActivo, string> = {
  DISPONIBLE: 'success',
  RESERVADO: 'tertiary',
  ASIGNADO: 'primary',
  'EN REPARACION': 'warning',
  EXTRAVIADO: 'danger',
  ROBADO: 'danger',
  BAJA: 'medium',
}

export type Accion = 'asignar' | 'devolver' | 'reparar' | 'regresoReparacion' | 'extravio' | 'robo' | 'recuperar' | 'baja'

export interface DefAccion {
  etiqueta: string
  movimiento: TipoMovimiento
  pidePersona?: boolean
  pideCondicion?: boolean
  pideMotivo?: boolean
  peligrosa?: boolean
}

export const ACCIONES: Record<Accion, DefAccion> = {
  asignar: { etiqueta: 'Asignar', movimiento: 'ASIGNACION', pidePersona: true, pideCondicion: true },
  devolver: { etiqueta: 'Registrar devolución', movimiento: 'DEVOLUCION', pideCondicion: true },
  reparar: { etiqueta: 'Enviar a reparación', movimiento: 'ENVIO A REPARACION', pideCondicion: true, pideMotivo: true },
  regresoReparacion: { etiqueta: 'Regreso de reparación', movimiento: 'REGRESO DE REPARACION', pideCondicion: true },
  extravio: { etiqueta: 'Reportar extravío', movimiento: 'EXTRAVIO', pideMotivo: true, peligrosa: true },
  robo: { etiqueta: 'Reportar robo', movimiento: 'ROBO', pideMotivo: true, peligrosa: true },
  recuperar: { etiqueta: 'Marcar recuperado', movimiento: 'DEVOLUCION', pideCondicion: true },
  baja: { etiqueta: 'Dar de baja', movimiento: 'BAJA', pideMotivo: true, peligrosa: true },
}

/** Acciones permitidas por estatus. RESERVADO lo maneja el flujo de altas (fase 2). */
export const TRANSICIONES: Record<EstatusActivo, Accion[]> = {
  DISPONIBLE: ['asignar', 'reparar', 'baja'],
  RESERVADO: ['asignar', 'devolver'],
  ASIGNADO: ['devolver', 'reparar', 'extravio', 'robo'],
  'EN REPARACION': ['regresoReparacion', 'baja'],
  EXTRAVIADO: ['recuperar', 'baja'],
  ROBADO: ['recuperar', 'baja'],
  BAJA: [],
}

/** Estatus resultante. Regreso de reparación vuelve a ASIGNADO si el equipo sigue a nombre de alguien. */
export function estatusDestino(accion: Accion, tienePersona: boolean): EstatusActivo {
  switch (accion) {
    case 'asignar': return 'ASIGNADO'
    case 'devolver': case 'recuperar': return 'DISPONIBLE'
    case 'reparar': return 'EN REPARACION'
    case 'regresoReparacion': return tienePersona ? 'ASIGNADO' : 'DISPONIBLE'
    case 'extravio': return 'EXTRAVIADO'
    case 'robo': return 'ROBADO'
    case 'baja': return 'BAJA'
  }
}

/** Acciones que dejan el activo sin persona asignada. */
export const LIBERA_PERSONA: Accion[] = ['devolver', 'recuperar', 'baja']
