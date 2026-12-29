// Listas anteriores (solo lectura): CATALOGO_DE_ACTIVOS y MOVIMIENTO_DE_ACTIVOS.
// Las columnas se buscan por su nombre visible, sin depender del nombre interno.
import { graphTodo, idSitio, idLista } from '../services/graph'
import { listarItems, type Item } from './comun'

interface ColumnaG { name: string; displayName: string }

const clave = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()

export interface ListaOrigen {
  titulo: string
  items: Item[]
  /** nombre visible → nombre interno (o undefined si no existe) */
  interno: (visible: string) => string | undefined
}

export async function leerOrigen(titulo: string): Promise<ListaOrigen> {
  const s = await idSitio()
  const l = await idLista(titulo)
  const cols = await graphTodo<ColumnaG>(`/sites/${s}/lists/${l}/columns?$select=name,displayName`)
  const mapa = new Map<string, string>()
  for (const c of cols) { mapa.set(clave(c.displayName), c.name); if (!mapa.has(clave(c.name))) mapa.set(clave(c.name), c.name) }
  const items = await listarItems(titulo)
  return { titulo, items, interno: (v) => mapa.get(clave(v)) }
}
