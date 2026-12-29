// Avisos (toasts) desde cualquier servicio; los muestra components/Avisos.tsx.
export type TipoAviso = 'ok' | 'error' | 'info'
export interface Aviso { id: number; texto: string; tipo: TipoAviso }

type Oyente = (a: Aviso) => void
const oyentes = new Set<Oyente>()
let n = 0

export function escucharAvisos(f: Oyente) { oyentes.add(f); return () => { oyentes.delete(f) } }

export function aviso(texto: string, tipo: TipoAviso = 'ok') {
  const a = { id: ++n, texto, tipo }
  oyentes.forEach((f) => f(a))
}

export function mensajeError(e: unknown): string {
  if (e instanceof Error) return e.message
  return typeof e === 'string' ? e : 'Error inesperado'
}

export function avisoError(e: unknown) { aviso(mensajeError(e), 'error') }
