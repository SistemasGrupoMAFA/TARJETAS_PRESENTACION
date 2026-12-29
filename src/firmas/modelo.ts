// Módulo temporal de firmas de correo: modelo de plantilla y datos.
// Las coordenadas y tamaños están en píxeles de la imagen de fondo (no de la salida).

export type Campo = 'nombre' | 'puesto' | 'telefonoDirecto' | 'telefonoMovil' | 'correo' | 'extra'
export const CAMPOS: { clave: Campo; etiqueta: string; columna: string; requerido?: boolean }[] = [
  { clave: 'nombre', etiqueta: 'Nombre', columna: 'NOMBRE', requerido: true },
  { clave: 'puesto', etiqueta: 'Puesto', columna: 'PUESTO' },
  { clave: 'telefonoDirecto', etiqueta: 'Teléfono directo', columna: 'TELEFONO_DIRECTO' },
  { clave: 'telefonoMovil', etiqueta: 'Teléfono móvil', columna: 'TELEFONO_MOVIL' },
  { clave: 'correo', etiqueta: 'Correo', columna: 'CORREO' },
  { clave: 'extra', etiqueta: 'Texto extra', columna: 'EXTRA' },
]

export type Datos = Record<Campo, string> & { archivo: string }

export type Alinear = 'left' | 'center' | 'right'
export type Transformar = 'ninguno' | 'mayusculas' | 'titulo' | 'minusculas'

interface Base {
  id: string
  etiqueta: string
  x: number
  y: number            // línea base del texto
  alinear: Alinear
  fuente: string       // nombre de una fuente integrada o de la plantilla
  tamano: number
  color: string
  transformar: Transformar
  anchoMax: number     // si el texto no cabe, se reduce el tamaño (mínimo 60 %)
  espaciado?: number   // espacio entre letras, px
}

export interface ElementoTexto extends Base {
  tipo: 'texto'
  campo: Campo
  prefijo: string
  formatoTelefono?: boolean
}

export interface Separador {
  tipo: 'linea' | 'texto' | 'ninguno'
  texto: string
  color: string
  grosor: number
  alto: number
  espacio: number      // separación a cada lado
}

/** Varios campos en una fila (p. ej. D y M). Los vacíos se omiten y el resto se recentra. */
export interface ElementoFila extends Base {
  tipo: 'fila'
  partes: { campo: Campo; prefijo: string }[]
  separador: Separador
  formatoTelefono?: boolean
}

export type Elemento = ElementoTexto | ElementoFila

export interface FuentePlantilla { nombre: string; archivo: string; url?: string }

export interface Plantilla {
  version: 1
  id: string
  nombre: string
  descripcion: string
  origen: 'integrada' | 'sharepoint' | 'local'
  fondo: string        // nombre del archivo (SharePoint) o URL (integrada)
  fondoUrl?: string    // URL lista para dibujar (objectURL o ruta pública)
  ancho: number
  alto: number
  salidaAncho: number  // ancho del PNG final
  elementos: Elemento[]
  fuentes: FuentePlantilla[]
}

export const FUENTES_INTEGRADAS: { nombre: string; url: string; peso: number }[] = [
  { nombre: 'D-DIN Bold', url: '/fuentes/D-DIN-Bold.woff2', peso: 700 },
  { nombre: 'D-DIN', url: '/fuentes/D-DIN.woff2', peso: 400 },
  { nombre: 'D-DIN Condensed', url: '/fuentes/D-DINCondensed.woff2', peso: 400 },
  { nombre: 'D-DIN Condensed Bold', url: '/fuentes/D-DINCondensed-Bold.woff2', peso: 700 },
  { nombre: 'Roboto Condensed', url: '/fuentes/RobotoCondensed-400.woff2', peso: 400 },
  { nombre: 'Roboto Condensed Bold', url: '/fuentes/RobotoCondensed-700.woff2', peso: 700 },
  { nombre: 'Arial', url: '', peso: 400 },
  { nombre: 'Arial Bold', url: '', peso: 700 },
]

const k = 3756 / 1877.68 // del .ai (pt) a la imagen de fondo (px)

/** Plantilla MAFA: diseño de Firma_electronica_MAFA_Jun2026, posiciones medidas del .ai. */
export const PLANTILLA_MAFA: Plantilla = {
  version: 1,
  id: 'mafa-2026',
  nombre: 'Grupo MAFA 2026',
  descripcion: 'Diseño oficial (junio 2026). Fuentes libres en lugar de DIN Alternate y Dax Condensed.',
  origen: 'integrada',
  fondo: '/firmas/mafa/fondo.png',
  fondoUrl: '/firmas/mafa/fondo.png',
  ancho: 3756,
  alto: 1130,
  salidaAncho: 1200,
  fuentes: [],
  elementos: [
    {
      id: 'nombre', tipo: 'texto', etiqueta: 'Nombre', campo: 'nombre', prefijo: '',
      x: Math.round(901.2 * k), y: Math.round(97.7 * k), alinear: 'center', fuente: 'D-DIN',
      tamano: Math.round(62 * k), color: '#ffffff', transformar: 'titulo', anchoMax: 1500,
    },
    {
      id: 'puesto', tipo: 'texto', etiqueta: 'Puesto', campo: 'puesto', prefijo: '',
      x: Math.round(901.4 * k), y: Math.round(153.8 * k), alinear: 'center', fuente: 'Roboto Condensed',
      tamano: Math.round(41 * k), color: '#ffffff', transformar: 'titulo', anchoMax: 1500, espaciado: 4,
    },
    {
      id: 'telefonos', tipo: 'fila', etiqueta: 'Teléfonos', formatoTelefono: true,
      partes: [{ campo: 'telefonoDirecto', prefijo: 'D ' }, { campo: 'telefonoMovil', prefijo: 'M ' }],
      x: Math.round(901.4 * k), y: Math.round(203.2 * k), alinear: 'center', fuente: 'Roboto Condensed',
      tamano: Math.round(31.5 * k), color: '#ffffff', transformar: 'ninguno', anchoMax: 1500, espaciado: 4,
      separador: { tipo: 'linea', texto: '|', color: '#dd0a1f', grosor: 2, alto: Math.round(31.7 * k), espacio: Math.round(30 * k) },
    },
  ],
}

export const DATOS_EJEMPLO: Datos = {
  nombre: 'ALBERTO LINARES', puesto: 'COORDINADOR DE CAPITAL HUMANO',
  telefonoDirecto: '4425378885', telefonoMovil: '4426051710', correo: 'alberto.linares@grupomafa.com', extra: '', archivo: '',
}

export const nuevoId = () => Math.random().toString(36).slice(2, 9)

/** Versión local: sustituye las rutas públicas por recursos embebidos (data URLs). */
export function usarRecursos(r: { fondoMafa: string; fuentes: Record<string, string> }) {
  PLANTILLA_MAFA.fondoUrl = r.fondoMafa
  for (const f of FUENTES_INTEGRADAS) if (r.fuentes[f.nombre]) f.url = r.fuentes[f.nombre]
}
