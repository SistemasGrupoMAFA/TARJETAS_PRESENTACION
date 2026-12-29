// Tipos de dominio = futuros DTO de la API en C#.
import type { EstatusActivo, Condicion, TipoMovimiento } from '../utils/estatus'

/** Persona del tenant. id = Id del usuario en el sitio de SharePoint (para columnas Persona). */
export interface PersonaRef { id: number; nombre: string; correo: string }

export interface Ref { id: number; nombre: string }

export interface TipoActivo {
  id: number
  clave: string
  nombreCarta: string
  prefijoFolio: string
  plantillaCarta: string
  camposRequeridos: string[]
  accesoriosDefecto: string
  requierePagare: boolean
  tienePin: boolean
  activo: boolean
}

export interface Licencia {
  id: number
  skuPartNumber: string
  skuId: string
  nombreComercial: string
  perfilSugerido: '' | 'OPER' | 'ADMIN' | 'AMBOS'
  activo: boolean
}

export interface DatosActivo {
  tipoId: number | null
  marca: string
  modelo: string
  numeroSerie: string
  estatus: EstatusActivo
  condicion: Condicion | ''
  empresaId: number | null
  procesador: string
  ram: string
  almacenamiento: string
  gpu: string
  sistemaOperativo: string
  macAddress: string
  numeroTelefono: string
  companiaTelefonica: string
  iccid: string
  planTelefonico: string
  imei: string
  imei2: string
  accesorios: string
  precioCompra: number | null
  valorReposicion: number | null
  fechaCompra: string | null
  factura: string
  idOrigen: string
  comentarios: string
}

export interface Activo extends DatosActivo {
  id: number
  folio: string
  personaAsignada: PersonaRef | null
  altaId: number | null
  fechaAsignacion: string | null
  tienePin: boolean
  creado: string
  modificado: string
}

export interface Movimiento {
  id: number
  folio: string
  activoId: number
  tipo: TipoMovimiento
  persona: PersonaRef | null
  estatusAnterior: EstatusActivo | ''
  estatusNuevo: EstatusActivo | ''
  condicion: Condicion | ''
  cartaId: number | null
  fecha: string
  realizo: PersonaRef | null
  comentarios: string
}

export interface Carta {
  id: number
  folio: string
  personaId: number | null
  nombreRecibe: string
  activoId: number
  estatus: string
  fechaEntrega: string | null
  escaneoFirmado: string
  pdfGenerado: string
  migrada: boolean
}
