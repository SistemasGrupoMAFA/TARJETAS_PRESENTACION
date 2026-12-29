// Cliente de Microsoft Graph v1.0 con token delegado.
import config from '../config'
import { obtenerToken, SCOPES_GRAPH } from '../auth/msal'
import { ErrorApi } from './errores'
import { log } from './log'

const BASE = 'https://graph.microsoft.com/v1.0'

export interface OpcionesGraph {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  raw?: boolean
  scopes?: string[]
}

const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

export async function graph<T = unknown>(ruta: string, op: OpcionesGraph = {}): Promise<T> {
  const url = ruta.startsWith('http') ? ruta : BASE + ruta
  const binario = op.body instanceof Blob || op.body instanceof ArrayBuffer
  for (let intento = 1; ; intento++) {
    const token = await obtenerToken(op.scopes ?? SCOPES_GRAPH)
    const r = await fetch(url, {
      method: op.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(op.body !== undefined && !binario ? { 'Content-Type': 'application/json' } : {}),
        ...op.headers,
      },
      body: op.body === undefined ? undefined : binario ? (op.body as BodyInit) : JSON.stringify(op.body),
    })
    if ((r.status === 429 || r.status === 503) && intento < 4) {
      await espera(Number(r.headers.get('Retry-After') ?? 2 ** intento) * 1000)
      continue
    }
    if (!r.ok) {
      const j = await r.json().catch(() => ({})) as { error?: { message?: string } }
      const mensaje = j.error?.message ?? `Error ${r.status}`
      log.error('graph', { ruta: ruta.split('?')[0], status: r.status, mensaje })
      throw new ErrorApi(mensaje, r.status)
    }
    if (op.raw) return r as unknown as T
    if (r.status === 204) return undefined as T
    const tipo = r.headers.get('Content-Type') ?? ''
    return (tipo.includes('json') ? await r.json() : await r.blob()) as T
  }
}

/** Recorre todas las páginas (@odata.nextLink). */
export async function graphTodo<T>(ruta: string, op: OpcionesGraph = {}): Promise<T[]> {
  const salida: T[] = []
  for (let url: string | undefined = ruta; url; ) {
    const j: { value: T[]; '@odata.nextLink'?: string } = await graph(url, op)
    salida.push(...j.value)
    url = j['@odata.nextLink']
  }
  return salida
}

// ───────── Caché de sitio, listas y drives ─────────
let sitioId: Promise<string> | null = null
const listas = new Map<string, Promise<string>>()
const drives = new Map<string, Promise<string>>()

export function idSitio(): Promise<string> {
  sitioId ??= graph<{ id: string }>(`/sites/${config.sharepoint.host}:${config.sharepoint.sitio}`).then((s) => s.id)
    .catch((e) => { sitioId = null; throw e })
  return sitioId
}

/** Id de una lista por su título (displayName). */
export function idLista(titulo: string): Promise<string> {
  let p = listas.get(titulo)
  if (!p) {
    p = (async () => {
      const s = await idSitio()
      const l = await graph<{ id: string }>(`/sites/${s}/lists/${encodeURIComponent(titulo)}?$select=id`)
      return l.id
    })()
    p.catch(() => listas.delete(titulo))
    listas.set(titulo, p)
  }
  return p
}

export function idDrive(tituloBiblioteca: string): Promise<string> {
  let p = drives.get(tituloBiblioteca)
  if (!p) {
    p = (async () => {
      const s = await idSitio()
      const l = await idLista(tituloBiblioteca)
      return (await graph<{ id: string }>(`/sites/${s}/lists/${l}/drive?$select=id`)).id
    })()
    p.catch(() => drives.delete(tituloBiblioteca))
    drives.set(tituloBiblioteca, p)
  }
  return p
}

export function limpiarCacheListas() { listas.clear(); drives.clear() }

export const PREFER_NO_INDEX = { Prefer: 'HonorNonIndexedQueriesWarningMayFailRandomly' }
