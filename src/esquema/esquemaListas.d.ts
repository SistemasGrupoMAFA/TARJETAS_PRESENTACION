// Tipos de esquemaListas.js (JavaScript a propósito: también lo lee Node sin compilar).
export type TipoColumna = 'texto' | 'multilinea' | 'numero' | 'moneda' | 'opcion' | 'fecha' | 'fechaHora' | 'booleano' | 'persona' | 'busqueda' | 'enlace'

export interface Columna {
  nombre: string
  tipo: TipoColumna
  requerido?: boolean
  indexado?: boolean
  unico?: boolean
  max?: number
  opciones?: string[]
  lista?: string
  multiple?: boolean
  descripcion?: string
}

export interface DefLista {
  nombre: string
  grupo: string
  descripcion: string
  plantilla?: 'biblioteca'
  titulo?: { nombre: string; unico?: boolean; descripcion?: string }
  columnas: Columna[]
}

export interface Ajustes {
  /** Permiso del grupo Capital Humano */
  ch: 'ninguno' | 'leer' | 'colaborar'
  adjuntos: boolean
  /** 0 = sin versiones */
  versiones: number
  ocultarBusqueda: boolean
  /** Cada quien ve y edita solo sus elementos (los administradores ven todo) */
  soloPropios?: boolean
  /** Columnas de la vista predeterminada, en orden */
  vista: string[]
}

export const EXTERNAS: Record<'EMPRESAS' | 'PUESTOS' | 'PROYECTOS', { lista: string; columna: string }>
export function configurarExternas(valores?: Partial<Record<string, { lista?: string; columna?: string } | undefined>>): void
export const ESTATUS: Record<string, string[]>
export const LISTAS: DefLista[]
export const AJUSTES: Record<string, Ajustes>
export function validarEsquema(listas?: DefLista[]): string[]
export function definicionColumna(c: Columna, idsListas?: Map<string, string>): Record<string, unknown>
