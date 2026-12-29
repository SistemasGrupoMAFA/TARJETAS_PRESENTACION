// Gestión de perfiles (solo Administrador). Los perfiles del panel se suman a los roles de Entra ID.
import { exigir, usuarioActual, sesionActual, cargarSesion, ROLES } from './sesion'
import { leerPerfiles, guardarValor, type Perfil } from './configuracion'
import { ErrorValidacion } from './errores'
import { registrarBitacora } from '../repos/bitacoraRepo'
import { sincronizarPersona } from './diagnostico'
import { log } from './log'

export const PERFILES = [
  { valor: ROLES.administrador, etiqueta: 'Administrador', descripcion: 'Todo el módulo: inventario, catálogos, reportes, migración, diagnóstico y perfiles' },
  { valor: ROLES.capitalHumano, etiqueta: 'Capital Humano', descripcion: 'Registra altas y bajas de personal (fase 2)' },
]
export const etiquetaPerfil = (v: string) => PERFILES.find((p) => p.valor.toLowerCase() === v.toLowerCase())?.etiqueta ?? v

export { leerPerfiles }
export type { Perfil }

/** Evita que quien edita se quite a sí mismo Administrador si no lo tiene por Entra ID. */
function revisarBloqueo(correo: string, quedaAdmin: boolean) {
  const s = sesionActual()
  if (correo === usuarioActual().correo && !quedaAdmin && !s.origen?.entra.administrador) {
    throw new ErrorValidacion('No puedes quitarte el perfil Administrador: perderías el acceso a esta pantalla. Pide a otro administrador que lo haga.')
  }
}

/** Refleja los perfiles en los grupos de SharePoint (permisos reales de las listas). No detiene el guardado. */
async function sincronizar(correo: string, perfiles: string[]): Promise<string[]> {
  const tiene = (v: string) => perfiles.some((x) => x.toLowerCase() === v.toLowerCase())
  try {
    return await sincronizarPersona(correo, { administrador: tiene(ROLES.administrador), capitalHumano: tiene(ROLES.capitalHumano) })
  } catch (e) {
    log.error('perfiles.sincronizar', { correo, error: e instanceof Error ? e.message : String(e) })
    return [`Grupos de SharePoint: ${e instanceof Error ? e.message : e}`]
  }
}

/** Guarda el perfil. Devuelve avisos de la sincronización con SharePoint (vacío = todo bien). */
export async function guardarPerfil(p: Perfil): Promise<string[]> {
  exigir('perfiles')
  const correo = p.correo.trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) throw new ErrorValidacion('Correo inválido')
  const perfiles = PERFILES.map((x) => x.valor).filter((v) => p.perfiles.includes(v))
  if (!perfiles.length) throw new ErrorValidacion('Elige al menos un perfil (o quita a la persona)')
  revisarBloqueo(correo, perfiles.includes(ROLES.administrador))
  const lista = await leerPerfiles() // lectura fresca antes de escribir
  const antes = lista.find((x) => x.correo.toLowerCase() === correo)
  const nuevo = { correo, nombre: p.nombre.trim() || antes?.nombre || correo, perfiles }
  await guardarValor('perfiles', [...lista.filter((x) => x.correo.toLowerCase() !== correo), nuevo]
    .sort((a, b) => a.nombre.localeCompare(b.nombre)))
  const avisos = await sincronizar(correo, perfiles)
  await registrarBitacora('CONFIG', 'PERFILES', antes ? 'EDITAR PERFIL' : 'AGREGAR PERFIL', usuarioActual().correo, { correo, antes: antes?.perfiles, despues: perfiles, avisos })
  if (correo === usuarioActual().correo) await cargarSesion()
  return avisos
}

export async function quitarPerfil(correo: string): Promise<string[]> {
  exigir('perfiles')
  const c = correo.toLowerCase()
  revisarBloqueo(c, false)
  const lista = await leerPerfiles()
  const antes = lista.find((x) => x.correo.toLowerCase() === c)
  if (!antes) return []
  await guardarValor('perfiles', lista.filter((x) => x.correo.toLowerCase() !== c))
  const avisos = await sincronizar(c, [])
  await registrarBitacora('CONFIG', 'PERFILES', 'QUITAR PERFIL', usuarioActual().correo, { correo: c, antes: antes.perfiles, avisos })
  if (c === usuarioActual().correo) await cargarSesion()
  return avisos
}
