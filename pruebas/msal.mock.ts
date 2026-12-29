// Sustituye src/auth/msal.ts en pruebas locales (sin tenant).
export const SCOPES_GRAPH = ['User.Read']
export const SCOPES_SP = ['sp']
export const SCOPES_ADMIN_LISTAS = ['Sites.Manage.All']
export const SCOPES_ADMIN_LICENCIAS = ['Organization.Read.All']
export const SCOPES_SP_ADMIN = ['sp-admin']
export const msal = {}
export async function iniciarMsal() { return { username: 'gustavo.munguia@grupomafa.com' } }
export async function iniciarSesion() {}
export async function cerrarSesion() {}
export async function obtenerToken() { return 'token-de-prueba' }
export function rolesDelToken() { return (localStorage.getItem('prueba.roles') ?? 'Administrador').split(',') }
