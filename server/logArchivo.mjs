// Un archivo por día (<prefijo>-AAAA-MM-DD.log), una línea JSON por evento, con retención.
import { appendFile, mkdir, readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'

const DIR = process.env.LOG_DIR ?? './logs'
const PREFIJO = process.env.LOG_PREFIJO ?? 'altas-activos'
const RETENCION = Number(process.env.LOG_RETENCION_DIAS ?? 90)
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: process.env.TZ_APP ?? 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' })

let listo = mkdir(DIR, { recursive: true })

export async function escribirLog(eventos) {
  await listo
  const lineas = eventos.map((e) => JSON.stringify(e)).join('\n') + '\n'
  await appendFile(join(DIR, `${PREFIJO}-${fmt.format(new Date())}.log`), lineas)
}

export async function limpiarLogs() {
  await listo
  const limite = Date.now() - RETENCION * 86400e3
  for (const f of await readdir(DIR)) {
    const m = f.match(/(\d{4}-\d{2}-\d{2})\.log$/)
    if (m && new Date(`${m[1]}T00:00:00Z`).getTime() < limite) await unlink(join(DIR, f)).catch(() => {})
  }
}
