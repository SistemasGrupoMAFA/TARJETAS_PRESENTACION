/** Mayúsculas sin acentos ni caracteres especiales (valores guardados y nombres de archivo). */
export function sinEspeciales(s: string, { mayusculas = true } = {}): string {
  const t = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ñ/gi, (m) => (m === 'ñ' ? 'n' : 'N'))
    .replace(/[^A-Za-z0-9 .,:_\-/()#]/g, '').replace(/\s+/g, ' ').trim()
  return mayusculas ? t.toUpperCase() : t
}

/** Para nombres de carpeta o archivo. */
export const nombreSeguro = (s: string) => sinEspeciales(s).replace(/[/:]/g, '-').replace(/\s/g, '_')

export const contiene = (texto: string | undefined | null, buscar: string) =>
  sinEspeciales(texto ?? '').includes(sinEspeciales(buscar))

export const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
export const formatoMoneda = (n?: number | null) => (n == null ? '' : moneda.format(n))

export const folio = (prefijo: string, id: number, anio?: number) =>
  `${prefijo}-${anio ? `${anio}-` : ''}${String(id).padStart(6, '0')}`
