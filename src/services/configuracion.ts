// Lectura y escritura de CONFIG_ALTAS (panel de configuración): un elemento por clave,
// con el valor como JSON en VALOR. El historial de versiones de SharePoint registra quién cambió qué.
import { listarItems, crearItem, actualizarItem, txt } from '../repos/comun'

export const LISTA_CONFIG = 'CONFIG_ALTAS'

export interface Perfil { correo: string; nombre: string; perfiles: string[] }

async function item(clave: string) {
  const items = await listarItems(LISTA_CONFIG, { filtro: `fields/Title eq '${clave}'`, respaldo: (c) => txt(c, 'Title') === clave })
  return items[0]
}

export async function leerValor<T>(clave: string): Promise<T | undefined> {
  const i = await item(clave)
  const v = i ? txt(i.fields, 'VALOR') : ''
  return v ? (JSON.parse(v) as T) : undefined
}

export async function guardarValor(clave: string, valor: unknown): Promise<void> {
  const i = await item(clave)
  const VALOR = JSON.stringify(valor, null, 1)
  if (i) await actualizarItem(LISTA_CONFIG, i.id, { VALOR })
  else await crearItem(LISTA_CONFIG, { Title: clave, VALOR })
}

export async function leerPerfiles(): Promise<Perfil[]> {
  return (await leerValor<Perfil[]>('perfiles')) ?? []
}

export async function leerPerfilesPanel(correo: string): Promise<string[]> {
  return (await leerPerfiles()).find((p) => p.correo.toLowerCase() === correo.toLowerCase())?.perfiles ?? []
}
