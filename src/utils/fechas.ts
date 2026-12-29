import config from '../config'

const ZONA = config.zonaHoraria ?? 'America/Mexico_City'
const fmtFecha = new Intl.DateTimeFormat('es-MX', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric' })
const fmtFechaHora = new Intl.DateTimeFormat('es-MX', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const fmtIso = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })

export const formatoFecha = (iso?: string | null) => (iso ? fmtFecha.format(new Date(iso)) : '')
export const formatoFechaHora = (iso?: string | null) => (iso ? fmtFechaHora.format(new Date(iso)) : '')

/** AAAA-MM-DD de hoy en la zona configurada (para <input type="date">). */
export const hoyIso = () => fmtIso.format(new Date())

/** Fecha sin hora → mediodía local (T18:00:00Z) para que no se recorra de día. */
export const fechaAGuardar = (aaaaMmDd?: string | null) => (aaaaMmDd ? `${aaaaMmDd.slice(0, 10)}T18:00:00Z` : null)

/** ISO guardado → AAAA-MM-DD en la zona configurada. */
export const fechaAInput = (iso?: string | null) => (iso ? fmtIso.format(new Date(iso)) : '')

export const anio = () => Number(fmtIso.format(new Date()).slice(0, 4))
