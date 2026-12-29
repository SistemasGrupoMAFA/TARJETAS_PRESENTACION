// Dibuja una firma en canvas a partir de una plantilla y los datos de una persona.
import { FUENTES_INTEGRADAS, type Plantilla, type Datos, type Elemento, type Transformar, type Campo } from './modelo'

// ───────── Fuentes ─────────
const cargadas = new Map<string, Promise<void>>()
const familia = (nombre: string) => `firma-${nombre.replace(/[^A-Za-z0-9]/g, '-')}`

function cargarFuente(nombre: string, url: string): Promise<void> {
  let p = cargadas.get(nombre + url)
  if (!p) {
    p = new FontFace(familia(nombre), `url(${url})`).load().then((f) => { document.fonts.add(f) })
    p.catch(() => cargadas.delete(nombre + url))
    cargadas.set(nombre + url, p)
  }
  return p
}

/** Carga las fuentes que usa la plantilla (integradas o subidas con ella). */
export async function prepararFuentes(p: Plantilla): Promise<string[]> {
  const avisos: string[] = []
  const usadas = new Set(p.elementos.map((e) => e.fuente))
  await Promise.all([...usadas].map(async (n) => {
    const propia = p.fuentes.find((f) => f.nombre === n)
    const integrada = FUENTES_INTEGRADAS.find((f) => f.nombre === n)
    const url = propia?.url ?? integrada?.url
    if (!url) { if (!integrada) avisos.push(`Fuente "${n}" no encontrada: se usa Arial`); return }
    try { await cargarFuente(n, url) } catch { avisos.push(`No se pudo cargar la fuente "${n}": se usa Arial`) }
  }))
  return avisos
}

function cssFuente(nombre: string, tamano: number, p: Plantilla): string {
  const integrada = FUENTES_INTEGRADAS.find((f) => f.nombre === nombre)
  if (integrada && !integrada.url) return `${integrada.peso} ${tamano}px Arial, Helvetica, sans-serif`
  const peso = integrada?.peso ?? 400
  const ok = p.fuentes.some((f) => f.nombre === nombre && f.url) || !!integrada
  return `${peso} ${tamano}px ${ok ? `"${familia(nombre)}", ` : ''}Arial, sans-serif`
}

// ───────── Texto ─────────
const MENORES = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a', 'al', 'para', 'por', 'con', 'o', 'u'])
/** Siglas que se conservan en mayúsculas aunque el texto venga todo en mayúsculas. */
export const SIGLAS = new Set(['TI', 'IT', 'RH', 'RRHH', 'SHE', 'HSE', 'QHSE', 'SSMA', 'SSO', 'QA', 'QC', 'BIM', 'MEP', 'SAP', 'ERP', 'CRM',
  'CEO', 'CFO', 'COO', 'CTO', 'CIO', 'MAFA', 'GPMA', 'MMFS', 'CDMX', 'QRO', 'MX', 'USA', 'II', 'III', 'IV', 'S.A.', 'C.V.'])

/** "COORDINADOR DE CAPITAL HUMANO" → "Coordinador de Capital Humano". Conserva siglas cortas sin vocales (TI, RRHH). */
export function aTitulo(s: string): string {
  return s.trim().replace(/\s+/g, ' ').split(' ').map((p, i) => {
    const min = p.toLowerCase()
    if (i > 0 && MENORES.has(min)) return min
    if (SIGLAS.has(p.toUpperCase())) return p.toUpperCase()
    if (p.length <= 4 && p === p.toUpperCase() && !/[AEIOUÁÉÍÓÚ]/i.test(p) && /[A-Z]/.test(p)) return p
    return min.replace(/(^|[-'.])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
  }).join(' ')
}

export function transformar(s: string, t: Transformar): string {
  switch (t) {
    case 'mayusculas': return s.toLocaleUpperCase('es-MX')
    case 'minusculas': return s.toLocaleLowerCase('es-MX')
    case 'titulo': return aTitulo(s)
    default: return s
  }
}

/** 4425378885 → +52 442 537 8885. Si no son 10 dígitos (o 12 con 52), se deja como viene. */
export function formatoTelefono(s: string): string {
  const d = s.replace(/\D/g, '')
  const diez = d.length === 12 && d.startsWith('52') ? d.slice(2) : d.length === 10 ? d : ''
  return diez ? `+52 ${diez.slice(0, 3)} ${diez.slice(3, 6)} ${diez.slice(6)}` : s.trim()
}

function valor(e: { formatoTelefono?: boolean }, campo: Campo, d: Datos): string {
  const v = (d[campo] ?? '').trim()
  if (!v) return ''
  return e.formatoTelefono && (campo === 'telefonoDirecto' || campo === 'telefonoMovil') ? formatoTelefono(v) : v
}

// ───────── Dibujo ─────────
export interface Caja { id: string; x: number; y: number; w: number; h: number }
export interface Resultado { avisos: string[]; cajas: Caja[] }

/** Ajusta el tamaño para que el ancho no pase de anchoMax (hasta 60 % del original). */
function ajustar(ctx: CanvasRenderingContext2D, e: Elemento, p: Plantilla, medir: (tam: number) => number) {
  let tam = e.tamano
  ctx.font = cssFuente(e.fuente, tam, p)
  let w = medir(tam)
  if (e.anchoMax > 0 && w > e.anchoMax) {
    tam = Math.max(e.tamano * 0.6, Math.floor(e.tamano * (e.anchoMax / w)))
    ctx.font = cssFuente(e.fuente, tam, p)
    w = medir(tam)
  }
  return { tam, w, reducido: tam < e.tamano, noCabe: e.anchoMax > 0 && w > e.anchoMax + 1 }
}

const inicioX = (x: number, w: number, a: string) => (a === 'center' ? x - w / 2 : a === 'right' ? x - w : x)

/** Dibuja la firma en un canvas del tamaño de la imagen de fondo (escala 1) o escalado. */
export function dibujar(ctx: CanvasRenderingContext2D, p: Plantilla, fondo: CanvasImageSource, d: Datos, escala = 1): Resultado {
  const avisos: string[] = []
  const cajas: Caja[] = []
  ctx.save()
  ctx.setTransform(escala, 0, 0, escala, 0, 0)
  ctx.imageSmoothingQuality = 'high'
  ctx.clearRect(0, 0, p.ancho, p.alto)
  ctx.drawImage(fondo, 0, 0, p.ancho, p.alto)
  ctx.textBaseline = 'alphabetic'
  for (const e of p.elementos) {
    ctx.fillStyle = e.color
    ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${e.espaciado ?? 0}px`
    if (e.tipo === 'texto') {
      const v = valor(e, e.campo, d)
      if (!v) continue
      const t = e.prefijo + transformar(v, e.transformar)
      const a = ajustar(ctx, e, p, () => ctx.measureText(t).width)
      const x0 = inicioX(e.x, a.w, e.alinear)
      ctx.textAlign = 'left'
      ctx.fillText(t, x0, e.y)
      cajas.push({ id: e.id, x: x0, y: e.y - a.tam * 0.8, w: a.w, h: a.tam })
      if (a.noCabe) avisos.push(`${e.etiqueta}: no cabe aunque se redujo`)
      else if (a.reducido) avisos.push(`${e.etiqueta}: se redujo el tamaño para que cupiera`)
    } else {
      const partes = e.partes.map((pt) => ({ t: valor(e, pt.campo, d) })).map((x, i) => (x.t ? e.partes[i].prefijo + transformar(x.t, e.transformar) : ''))
        .filter(Boolean)
      if (!partes.length) continue
      const s = e.separador
      const anchoSep = () => (s.tipo === 'linea' ? s.grosor : s.tipo === 'texto' ? ctx.measureText(s.texto).width : 0)
      const medir = () => partes.reduce((acc, t) => acc + ctx.measureText(t).width, 0)
        + (partes.length - 1) * (s.tipo === 'ninguno' ? s.espacio : anchoSep() + 2 * s.espacio)
      const a = ajustar(ctx, e, p, medir)
      const factor = a.tam / e.tamano
      let x = inicioX(e.x, a.w, e.alinear)
      cajas.push({ id: e.id, x, y: e.y - a.tam * 0.8, w: a.w, h: a.tam })
      ctx.textAlign = 'left'
      partes.forEach((t, i) => {
        ctx.fillStyle = e.color
        ctx.fillText(t, x, e.y)
        x += ctx.measureText(t).width
        if (i === partes.length - 1) return
        if (s.tipo === 'ninguno') { x += s.espacio; return }
        x += s.espacio
        if (s.tipo === 'linea') {
          ctx.fillStyle = s.color
          const alto = s.alto * factor
          // centrada en la altura de las mayúsculas (≈ 0.7 del tamaño sobre la línea base)
          ctx.fillRect(x, e.y - a.tam * 0.35 - alto / 2, s.grosor, alto)
          x += s.grosor
        } else {
          ctx.fillStyle = s.color
          ctx.fillText(s.texto, x, e.y)
          x += ctx.measureText(s.texto).width
        }
        x += s.espacio
      })
      if (a.noCabe) avisos.push(`${e.etiqueta}: no cabe aunque se redujo`)
      else if (a.reducido) avisos.push(`${e.etiqueta}: se redujo el tamaño para que cupiera`)
    }
  }
  ctx.restore()
  return { avisos, cajas }
}

// ───────── Imágenes ─────────
const imagenes = new Map<string, Promise<HTMLImageElement>>()
export function cargarImagen(url: string): Promise<HTMLImageElement> {
  let p = imagenes.get(url)
  if (!p) {
    p = new Promise((ok, mal) => {
      const img = new Image()
      img.onload = () => ok(img)
      img.onerror = () => mal(new Error('No se pudo cargar la imagen de fondo'))
      img.src = url
    })
    p.catch(() => imagenes.delete(url))
    imagenes.set(url, p)
  }
  return p
}

/** PNG final con el ancho de salida de la plantilla. */
export async function generarPng(p: Plantilla, d: Datos): Promise<{ blob: Blob; avisos: string[] }> {
  const fondo = await cargarImagen(p.fondoUrl ?? p.fondo)
  const escala = p.salidaAncho / p.ancho
  const c = document.createElement('canvas')
  c.width = Math.round(p.ancho * escala)
  c.height = Math.round(p.alto * escala)
  const ctx = c.getContext('2d')!
  const { avisos } = dibujar(ctx, p, fondo, d, escala)
  const blob = await new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo generar el PNG'))), 'image/png'))
  return { blob, avisos }
}
