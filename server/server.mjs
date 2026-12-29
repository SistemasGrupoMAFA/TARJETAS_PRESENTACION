// Servidor sin dependencias: estáticos de dist/ con fallback SPA, /api/log y /salud.
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join, normalize, extname, resolve } from 'node:path'
import { escribirLog, limpiarLogs } from './logArchivo.mjs'

const PUERTO = Number(process.env.PORT ?? 8080)
const RAIZ = resolve(process.env.DIST ?? './dist')
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
}
const LIMITE_BYTES = 32 * 1024
const POR_LOTE = 20
const POR_MINUTO = 120
const conteo = new Map()

function permitido(ip) {
  const ahora = Date.now()
  const c = conteo.get(ip)
  if (!c || ahora - c.inicio > 60e3) { conteo.set(ip, { inicio: ahora, n: 1 }); return true }
  return ++c.n <= POR_MINUTO
}

async function api(req, res) {
  if (req.method !== 'POST') return responder(res, 405)
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() ?? req.socket.remoteAddress ?? ''
  if (!permitido(ip)) return responder(res, 429)
  let cuerpo = ''
  for await (const parte of req) {
    cuerpo += parte
    if (cuerpo.length > LIMITE_BYTES) return responder(res, 413)
  }
  try {
    const eventos = JSON.parse(cuerpo)
    if (!Array.isArray(eventos)) return responder(res, 400)
    await escribirLog(eventos.slice(0, POR_LOTE).map((e) => ({ ...e, ip })))
    responder(res, 204)
  } catch { responder(res, 400) }
}

function responder(res, status, cuerpo = '') {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end(cuerpo)
}

async function estatico(req, res) {
  const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const archivo = normalize(join(RAIZ, ruta))
  if (!archivo.startsWith(RAIZ)) return responder(res, 400) // path traversal
  let destino = archivo
  try {
    const s = await stat(destino)
    if (s.isDirectory()) destino = join(destino, 'index.html')
  } catch {
    if (extname(ruta)) return responder(res, 404)
    destino = join(RAIZ, 'index.html') // rutas de React
  }
  const tipo = TIPOS[extname(destino)] ?? 'application/octet-stream'
  const cache = ruta.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
  res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' })
  createReadStream(destino).on('error', () => res.end()).pipe(res)
}

createServer((req, res) => {
  const url = req.url ?? '/'
  if (url === '/salud') return responder(res, 200, 'ok')
  if (url.startsWith('/api/log')) return void api(req, res)
  if (req.method !== 'GET' && req.method !== 'HEAD') return responder(res, 405)
  return void estatico(req, res)
}).listen(PUERTO, () => console.log(`Altas y Activos en :${PUERTO}`))

limpiarLogs().catch(() => {})
setInterval(() => limpiarLogs().catch(() => {}), 12 * 3600e3)
