// Logs del cliente: lotes a /api/log (keepalive). Nunca registrar tokens, secretos ni archivos.
import config from '../config'

type Nivel = 'info' | 'aviso' | 'error'
interface Evento { nivel: Nivel; evento: string; datos?: unknown; fecha: string; usuario?: string }

const cola: Evento[] = []
let temporizador: ReturnType<typeof setTimeout> | null = null
let usuario: string | undefined

export function usuarioLog(correo?: string) { usuario = correo }

function enviar() {
  temporizador = null
  if (!cola.length) return
  const lote = cola.splice(0, 20)
  fetch('/api/log', {
    method: 'POST', keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lote),
  }).catch(() => { /* sin red: se pierde el lote */ })
  if (cola.length) temporizador = setTimeout(enviar, 1000)
}

function registrar(nivel: Nivel, evento: string, datos?: unknown) {
  if (config.log?.habilitado === false) return
  if (nivel === 'error') console.error(evento, datos)
  cola.push({ nivel, evento, datos, fecha: new Date().toISOString(), usuario })
  if (cola.length > 200) cola.splice(0, cola.length - 200)
  temporizador ??= setTimeout(enviar, 2000)
}

export const log = {
  info: (e: string, d?: unknown) => registrar('info', e, d),
  aviso: (e: string, d?: unknown) => registrar('aviso', e, d),
  error: (e: string, d?: unknown) => registrar('error', e, d),
}
