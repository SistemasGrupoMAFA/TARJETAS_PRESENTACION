import { useEffect, useState } from 'react'

export type Tema = 'claro' | 'oscuro' | 'sistema'
const CLAVE = 'altasActivos.tema'

function leer(): Tema {
  try { return (localStorage.getItem(CLAVE) as Tema) || 'sistema' } catch { return 'sistema' }
}

export function aplicarTema(t: Tema = leer()) {
  const oscuro = t === 'oscuro' || (t === 'sistema' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('ion-palette-dark', oscuro)
}

export function useTema() {
  const [tema, setTema] = useState<Tema>(leer)
  useEffect(() => {
    aplicarTema(tema)
    try { localStorage.setItem(CLAVE, tema) } catch { /* sin almacenamiento */ }
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const f = () => aplicarTema(tema)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [tema])
  return { tema, setTema }
}
