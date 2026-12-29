import { useCallback, useEffect, useRef, useState } from 'react'
import { avisoError } from '../services/ui'

/** Carga asíncrona con estado. Los errores se muestran como aviso. */
export function useCargar<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [datos, setDatos] = useState<T | undefined>(undefined)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | undefined>(undefined)
  const vigente = useRef(0)
  const recargar = useCallback(async () => {
    const n = ++vigente.current
    setCargando(true)
    try {
      const r = await fn()
      if (n === vigente.current) { setDatos(r); setError(undefined) }
    } catch (e) {
      if (n === vigente.current) { setError(e instanceof Error ? e.message : String(e)); avisoError(e) }
    } finally {
      if (n === vigente.current) setCargando(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { void recargar() }, [recargar])
  return { datos, cargando, error, recargar, setDatos }
}
