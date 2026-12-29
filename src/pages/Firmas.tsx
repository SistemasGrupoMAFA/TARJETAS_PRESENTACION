// Firmas de correo dentro de la app: plantillas en SharePoint y registro en BITACORA.
import FirmasPantalla from '../firmas/FirmasPantalla'
import { almacenSharePoint } from '../firmas/plantillasRepo'
import { registrarBitacora } from '../repos/bitacoraRepo'
import { usuarioActual } from '../services/sesion'

const registrar = (accion: string, detalle: Record<string, unknown>) =>
  registrarBitacora('CONFIG', `FIRMA:${String(detalle.plantilla ?? '')}`, accion, usuarioActual().correo, detalle)

export default function Firmas() {
  return <FirmasPantalla almacen={almacenSharePoint} registrar={registrar} />
}
