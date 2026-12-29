// Copia este archivo como src/config.js y llena los valores del tenant.
// Es JavaScript a propósito: también lo leen los scripts de Node.
export default {
  app: { nombre: 'Altas y Activos', version: '0.2.1' },

  // Registro de app tipo SPA en Entra ID
  msal: {
    clientId: '00000000-0000-0000-0000-000000000000',
    tenantId: '00000000-0000-0000-0000-000000000000',
    redirectUri: '', // vacío = window.location.origin
  },

  sharepoint: {
    host: 'grupomafa.sharepoint.com',
    sitio: '/sites/Sistemas',
  },

  // Valores de los app roles del registro (claim "roles").
  // Administrador: ve todo y gestiona los perfiles. Los demás son roles secundarios.
  roles: {
    administrador: 'Administrador',
    capitalHumano: 'CapitalHumano',
  },

  // Listas existentes que solo se leen (no se modifican)
  externas: {
    EMPRESAS: { lista: 'EMPRESAS', columna: 'Title' },
    PUESTOS: { lista: 'PUESTOS', columna: 'Title' },
    PROYECTOS: { lista: 'PROYECTOS', columna: 'field_0' },
  },

  // Grupos de SharePoint que crea Diagnóstico → Configurar sitio. Perfiles los mantiene al día.
  permisos: {
    grupoAdministradores: 'Altas y Activos - Administradores',
    grupoCapitalHumano: 'Altas y Activos - Capital Humano',
  },

  // Listas anteriores para la migración (fase 1)
  migracion: {
    catalogo: 'CATALOGO_DE_ACTIVOS',
    movimientos: 'MOVIMIENTO_DE_ACTIVOS',
  },

  zonaHoraria: 'America/Mexico_City',
  log: { habilitado: true },
}
