// Cliente REST de SharePoint para lo que Graph no cubre: datos adjuntos y usuarios del sitio.
import config from '../config'
import { obtenerToken, SCOPES_SP } from '../auth/msal'
import { ErrorApi } from './errores'
import { log } from './log'

const BASE = () => `https://${config.sharepoint.host}${config.sharepoint.sitio}/_api`

/** Escapa un texto para usarlo dentro de '...' en una URL de REST. */
export const literal = (s: string) => s.replace(/'/g, "''")

export interface OpcionesSp { method?: string; body?: unknown; como?: 'json' | 'blob'; headers?: Record<string, string>; scopes?: string[] }

export async function sp<T = unknown>(ruta: string, op: OpcionesSp = {}): Promise<T> {
  const token = await obtenerToken(op.scopes ?? SCOPES_SP)
  const r = await fetch(BASE() + ruta, {
    method: op.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json;odata=nometadata',
      ...(op.body !== undefined ? { 'Content-Type': 'application/json;odata=nometadata' } : {}),
      ...op.headers,
    },
    body: op.body === undefined ? undefined : JSON.stringify(op.body),
  })
  if (!r.ok) {
    const j = await r.json().catch(() => ({})) as { 'odata.error'?: { message?: { value?: string } } }
    const mensaje = j['odata.error']?.message?.value ?? `Error SharePoint ${r.status}`
    log.error('sharepoint', { ruta: ruta.split('?')[0], status: r.status, mensaje })
    throw new ErrorApi(mensaje, r.status)
  }
  if (op.como === 'blob') return (await r.blob()) as T
  if (r.status === 204 || r.headers.get('Content-Length') === '0') return undefined as T
  const texto = await r.text()
  return (texto ? JSON.parse(texto) : undefined) as T
}

/** Actualiza propiedades de un objeto de SharePoint (MERGE). */
export function spMerge(ruta: string, body: Record<string, unknown>, scopes?: string[]) {
  return sp(ruta, { method: 'POST', body, scopes, headers: { 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' } })
}
