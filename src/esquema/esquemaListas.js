// Esquema de listas y bibliotecas del módulo "Altas y Activos" (Grupo MAFA).
// Fuente única: lo usan la app (Diagnóstico) y scripts/listas/crear-listas.mjs.
// Es JavaScript a propósito (como config.js): Node lo lee sin compilar. Nombres internos sin acentos ni espacios, máx. 32 caracteres.
//
// Reglas:
// - Cada lista tiene un FOLIO legible en Title, derivado del ID (ALT-2026-000123),
//   para que dos registros simultáneos no choquen.
// - Las listas que ya existen (empresas, puestos, PROYECTOS) NO se modifican: solo se
//   relacionan por búsqueda. Sus nombres y columnas se configuran en EXTERNAS / .env.
// - No hay catálogo de empleados (en planeación): la persona se guarda en ALTAS y, una
//   vez creada su cuenta, se referencia con columnas Persona del tenant.
// - ACTIVOS guarda el estado actual; MOVIMIENTOS_ACTIVOS es el historial (solo se agrega).
// - Las columnas únicas opcionales (serie, IMEI, correo) se indexan y su unicidad la
//   valida el servicio, porque SharePoint no admite varios vacíos en una columna única.
// - Nunca se guardan contraseñas. El PIN de los equipos se guarda cifrado por el
//   contenedor "provision" (la llave vive solo en su .env).

const t = (nombre, o = {}) => ({ nombre, tipo: 'texto', ...o })
const ml = (nombre, o = {}) => ({ nombre, tipo: 'multilinea', ...o })
const num = (nombre, o = {}) => ({ nombre, tipo: 'numero', ...o })
const mon = (nombre, o = {}) => ({ nombre, tipo: 'moneda', ...o })
const op = (nombre, opciones, o = {}) => ({ nombre, tipo: 'opcion', opciones, ...o })
const f = (nombre, o = {}) => ({ nombre, tipo: 'fecha', ...o })
const fh = (nombre, o = {}) => ({ nombre, tipo: 'fechaHora', ...o })
const b = (nombre, o = {}) => ({ nombre, tipo: 'booleano', ...o })
const p = (nombre, o = {}) => ({ nombre, tipo: 'persona', ...o })
const bus = (nombre, lista, o = {}) => ({ nombre, tipo: 'busqueda', lista, ...o })
const url = (nombre, o = {}) => ({ nombre, tipo: 'enlace', ...o })
const activo = () => b('ACTIVO', { descripcion: 'NO = ya no se ofrece en formularios (no se borra)' })

// Listas existentes (solo lectura). La app las toma de config.externas y el script del .env.
export const EXTERNAS = {
  EMPRESAS: { lista: 'EMPRESAS', columna: 'Title' },
  PUESTOS: { lista: 'PUESTOS', columna: 'Title' },
  // Segmentos 1 a 101 = departamentos (lo filtra la app). field_0 = SEGMENTO (Número).
  PROYECTOS: { lista: 'PROYECTOS', columna: 'field_0' },
}

/** Sobrescribe nombres de listas externas: { EMPRESAS: { lista, columna } } */
export function configurarExternas(valores = {}) {
  for (const [k, v] of Object.entries(valores)) {
    if (EXTERNAS[k] && v) EXTERNAS[k] = { lista: v.lista ?? EXTERNAS[k].lista, columna: v.columna ?? EXTERNAS[k].columna }
  }
}

export const ESTATUS = {
  alta: ['BORRADOR', 'ENVIADA', 'OBSERVADA', 'AUTORIZADA', 'ESPERANDO EQUIPO', 'EN PROVISION',
    'LICENCIA PENDIENTE', 'ERROR PROVISION', 'PENDIENTE ENTREGA', 'COMPLETADA', 'RECHAZADA', 'CANCELADA'],
  baja: ['BORRADOR', 'ENVIADA', 'OBSERVADA', 'PROGRAMADA', 'EN PROCESO', 'ERROR', 'EQUIPO PENDIENTE',
    'COMPLETADA', 'RECHAZADA', 'CANCELADA'],
  motivoBaja: ['RENUNCIA', 'TERMINO DE CONTRATO', 'DESPIDO', 'FIN DE OBRA', 'OTRO'],
  perfil: ['OPER', 'ADMIN'],
  activo: ['DISPONIBLE', 'RESERVADO', 'ASIGNADO', 'EN REPARACION', 'EXTRAVIADO', 'ROBADO', 'BAJA'],
  movimiento: ['ALTA INVENTARIO', 'RESERVA', 'ASIGNACION', 'DEVOLUCION', 'ENVIO A REPARACION',
    'REGRESO DE REPARACION', 'EXTRAVIO', 'ROBO', 'BAJA', 'CAMBIO DE DATOS'],
  condicion: ['NUEVO', 'BUENO', 'REGULAR', 'DANADO', 'NO FUNCIONA'],
  compania: ['TELCEL', 'ATT', 'MOVISTAR', 'OTRA'],
  carta: ['GENERADA', 'FIRMADA', 'LIBERADA', 'CANCELADA'],
  incidente: ['ABIERTO', 'EN REVISION', 'EN REPARACION', 'CERRADO'],
  tipoIncidente: ['DANO', 'EXTRAVIO', 'ROBO', 'FALLA', 'OTRO'],
  responsabilidad: ['POR DEFINIR', 'EMPLEADO', 'EMPRESA', 'GARANTIA', 'ASEGURADORA'],
  cola: ['PENDIENTE', 'PROGRAMADO', 'EN PROCESO', 'HECHO', 'ERROR', 'CANCELADO'],
  accionCola: [
    // Alta
    'CREAR CUENTA', 'ASIGNAR LICENCIA', 'CONFIGURAR BUZON', 'AGREGAR GRUPOS', 'GENERAR FIRMA',
    'GENERAR CARTAS', 'ENVIAR BIENVENIDA', 'RESTABLECER CONTRASENA', 'CIFRAR PIN',
    // Baja
    'BLOQUEAR CUENTA', 'CONVERTIR BUZON', 'DAR ACCESO BUZON', 'OCULTAR DE LISTA GLOBAL',
    'QUITAR GRUPOS', 'QUITAR LICENCIA'],
  lote: ['VALIDANDO', 'CON ERRORES', 'CARGADO', 'CANCELADO'],
  documento: ['INE FRENTE', 'INE REVERSO', 'CARTA RESPONSIVA', 'CARTA FIRMADA', 'FIRMA CORREO',
    'MANUAL FIRMA', 'OTRO'],
}

export const LISTAS = [
  // ───────────── Configuración y catálogos propios ─────────────
  {
    nombre: 'CONFIG_ALTAS', grupo: 'Configuración',
    descripcion: 'Panel de configuración: ajustes, perfiles y consecutivos (mismo patrón que CONFIG_APP).',
    titulo: { nombre: 'CLAVE', unico: true, descripcion: 'ajustes | perfiles | consecutivos' },
    columnas: [ml('VALOR', { descripcion: 'JSON' })],
  },
  {
    nombre: 'CAT_LICENCIAS', grupo: 'Catálogo',
    descripcion: 'Licencias de Microsoft 365 que Sistemas puede asignar. La disponibilidad se lee en vivo de Graph.',
    titulo: { nombre: 'SKU_PART_NUMBER', unico: true, descripcion: 'p. ej. O365_BUSINESS_PREMIUM' },
    columnas: [
      t('SKU_ID', { requerido: true, indexado: true, descripcion: 'GUID de subscribedSkus' }),
      t('NOMBRE_COMERCIAL', { requerido: true }),
      op('PERFIL_SUGERIDO', ['OPER', 'ADMIN', 'AMBOS'], { descripcion: 'Se propone al autorizar según TIPO_PERFIL' }),
      activo(),
    ],
  },
  {
    nombre: 'CAT_TIPOS_ACTIVO', grupo: 'Catálogo',
    descripcion: 'Tipos de activo, plantilla de carta y campos obligatorios por tipo.',
    titulo: { nombre: 'CLAVE', unico: true, descripcion: 'COMPUTADORA, CELULAR, MODEM...' },
    columnas: [
      t('NOMBRE_CARTA', { requerido: true, descripcion: 'Texto en la carta, p. ej. LAPTOP' }),
      t('PREFIJO_FOLIO', { max: 5 }),
      t('PLANTILLA_CARTA', { descripcion: 'Archivo HTML en PLANTILLAS' }),
      t('CAMPOS_REQUERIDOS', { descripcion: 'Columnas de ACTIVOS obligatorias, separadas por coma' }),
      t('ACCESORIOS_DEFECTO', { descripcion: 'p. ej. CARGADOR' }),
      b('REQUIERE_PAGARE'),
      b('TIENE_PIN'),
      activo(),
    ],
  },

  // ───────────── Flujo de personas ─────────────
  {
    nombre: 'LOTES_CARGA', grupo: 'Flujo',
    descripcion: 'Cada carga masiva de Excel.',
    titulo: { nombre: 'FOLIO', unico: true, descripcion: 'LOT-2026-0007' },
    columnas: [
      op('TIPO_CARGA', ['ALTAS', 'ACTIVOS'], { requerido: true }),
      op('ESTATUS', ESTATUS.lote, { requerido: true }),
      num('TOTAL'), num('VALIDOS'), num('CON_ERROR'),
      url('ARCHIVO'),
      ml('RESUMEN_ERRORES'),
    ],
  },
  {
    nombre: 'ALTAS', grupo: 'Flujo',
    descripcion: 'Registro de Capital Humano (es la solicitud). Sistemas autoriza, asigna equipo y el servicio aprovisiona.',
    titulo: { nombre: 'FOLIO', unico: true, descripcion: 'ALT-2026-000123' },
    columnas: [
      num('NUMERO_EMPLEADO', { requerido: true, indexado: true, descripcion: 'Consecutivo interno desde 1 (CONFIG_ALTAS.consecutivos)' }),
      t('PRIMER_NOMBRE', { requerido: true }),
      t('SEGUNDO_NOMBRE'),
      t('APELLIDO_PATERNO', { requerido: true }),
      t('APELLIDO_MATERNO'),
      t('NOMBRE_COMPLETO', { indexado: true, descripcion: 'Lo calcula la app' }),
      t('TELEFONO_CONTACTO', { requerido: true, max: 15, descripcion: 'Personal, no aparece en la firma' }),
      t('TELEFONO_DIRECTO', { max: 20, descripcion: 'Firma (D). Si está vacío se omite' }),
      t('TELEFONO_MOVIL', { max: 20, descripcion: 'Firma (M). Si está vacío se omite' }),
      t('CORREO_PERSONAL'),
      bus('EMPRESA', 'EMPRESAS', { requerido: true, indexado: true }),
      bus('SEGMENTO', 'PROYECTOS', { requerido: true, indexado: true, descripcion: 'Departamento: segmentos 1 a 101' }),
      bus('PUESTO', 'PUESTOS', { requerido: true }),
      op('TIPO_PERFIL', ESTATUS.perfil, { requerido: true, descripcion: 'OPER → COMUNICADO; ADMIN → COMUNICADO y COMUNICADO INTERNO' }),
      p('JEFE_INMEDIATO'),
      f('FECHA_INGRESO', { requerido: true }),
      op('TIPO_ALTA', ['NUEVO INGRESO', 'REINGRESO'], { requerido: true }),
      op('ESTATUS', ESTATUS.alta, { requerido: true, indexado: true }),
      op('ORIGEN', ['MANUAL', 'CARGA MASIVA'], { requerido: true }),
      bus('LOTE', 'LOTES_CARGA'),
      p('SOLICITO'),
      fh('FECHA_ENVIO'),
      p('AUTORIZO', { descripcion: 'Firma como ENTREGA en las cartas' }),
      fh('FECHA_AUTORIZACION'),
      ml('OBSERVACIONES', { descripcion: 'Motivo de observación o rechazo' }),
      bus('LICENCIA', 'CAT_LICENCIAS', { descripcion: 'La elige Sistemas al autorizar' }),
      t('CORREO_ASIGNADO', { indexado: true }),
      t('ENTRA_OBJECT_ID', { indexado: true }),
      p('PERSONA', { descripcion: 'La cuenta creada (para relacionar activos y bajas)' }),
      b('INE_VALIDADA', { descripcion: 'Sistemas comparó los datos con la INE' }),
      b('CUENTA_CREADA'), b('LICENCIA_ASIGNADA'), b('GRUPOS_ASIGNADOS'), b('FIRMA_GENERADA'),
      b('BIENVENIDA_ENVIADA'), b('CARTAS_GENERADAS'), b('CARTAS_FIRMADAS'),
      fh('FECHA_COMPLETADA'),
      ml('COMENTARIOS'),
    ],
  },
  {
    nombre: 'BAJAS', grupo: 'Flujo',
    descripcion: 'Capital Humano registra, Sistemas autoriza; el servicio ejecuta en la fecha efectiva. La cuenta se conserva desactivada.',
    titulo: { nombre: 'FOLIO', unico: true, descripcion: 'BAJ-2026-000045' },
    columnas: [
      p('PERSONA', { requerido: true, indexado: true }),
      bus('ALTA', 'ALTAS', { descripcion: 'Si la persona entró por este módulo' }),
      num('NUMERO_EMPLEADO', { indexado: true }),
      f('FECHA_EFECTIVA', { requerido: true, indexado: true }),
      op('MOTIVO', ESTATUS.motivoBaja, { requerido: true }),
      op('ESTATUS', ESTATUS.baja, { requerido: true, indexado: true }),
      p('SOLICITO'),
      fh('FECHA_ENVIO'),
      p('AUTORIZO'),
      fh('FECHA_AUTORIZACION'),
      ml('OBSERVACIONES'),
      // Opciones (por defecto desde el panel; Sistemas puede cambiarlas por baja)
      b('OPC_CONVERTIR_BUZON'), b('OPC_OCULTAR_LISTA_GLOBAL'), b('OPC_QUITAR_GRUPOS'), b('OPC_QUITAR_LICENCIA'),
      ml('ACCESO_BUZON', { descripcion: 'Correos con acceso al buzón compartido (por defecto: todos los administradores)' }),
      // Resultado
      b('CUENTA_BLOQUEADA'), b('BUZON_CONVERTIDO'), b('LISTA_GLOBAL_OCULTO'), b('GRUPOS_RETIRADOS'),
      b('LICENCIA_RETIRADA'), b('EQUIPO_RECIBIDO'),
      fh('FECHA_COMPLETADA'),
      ml('COMENTARIOS'),
    ],
  },

  // ───────────── Inventario ─────────────
  {
    nombre: 'ACTIVOS', grupo: 'Inventario',
    descripcion: 'Inventario con estado actual. Celulares incluyen su SIM. El historial está en MOVIMIENTOS_ACTIVOS.',
    titulo: { nombre: 'FOLIO', unico: true, descripcion: 'ACT-000123 o prefijo por tipo' },
    columnas: [
      bus('TIPO', 'CAT_TIPOS_ACTIVO', { requerido: true, indexado: true }),
      t('MARCA', { requerido: true }),
      t('MODELO', { requerido: true }),
      t('NUMERO_SERIE', { indexado: true }),
      op('ESTATUS', ESTATUS.activo, { requerido: true, indexado: true }),
      op('CONDICION', ESTATUS.condicion),
      p('PERSONA_ASIGNADA', { indexado: true }),
      bus('ALTA', 'ALTAS', { descripcion: 'Alta que originó la asignación o reserva' }),
      f('FECHA_ASIGNACION'),
      bus('EMPRESA', 'EMPRESAS', { requerido: true, indexado: true }),
      t('PROCESADOR'), t('RAM'), t('ALMACENAMIENTO'), t('GPU'), t('SISTEMA_OPERATIVO'),
      t('MAC_ADDRESS', { max: 17 }),
      t('NUMERO_TELEFONO', { max: 15, indexado: true }),
      op('COMPANIA_TELEFONICA', ESTATUS.compania),
      t('ICCID', { max: 22, indexado: true, descripcion: 'Número de la SIM' }),
      t('PLAN_TELEFONICO'),
      t('IMEI', { max: 15, indexado: true }),
      t('IMEI2', { max: 15 }),
      ml('PIN_CIFRADO', { descripcion: 'Lo escribe y descifra solo el servicio; cada consulta queda en BITACORA' }),
      t('ACCESORIOS'),
      mon('PRECIO_COMPRA'),
      mon('VALOR_REPOSICION', { descripcion: 'Monto del pagaré' }),
      f('FECHA_COMPRA'),
      t('FACTURA'),
      t('ID_ORIGEN', { indexado: true, descripcion: 'ID en CATALOGO_DE_ACTIVOS (migración)' }),
      ml('COMENTARIOS'),
    ],
  },
  {
    nombre: 'CARTAS_RESPONSIVAS', grupo: 'Inventario',
    descripcion: 'Una carta y pagaré por activo. El folio es el No. Único del pagaré.',
    titulo: { nombre: 'FOLIO', unico: true, descripcion: 'CR-2026-000123' },
    columnas: [
      p('PERSONA', { requerido: true, indexado: true }),
      t('NOMBRE_RECIBE', { requerido: true, descripcion: 'Como aparece en la carta' }),
      bus('ACTIVO', 'ACTIVOS', { requerido: true, indexado: true }),
      bus('ALTA', 'ALTAS', { indexado: true }),
      bus('EMPRESA', 'EMPRESAS', { requerido: true }),
      op('ESTATUS', ESTATUS.carta, { requerido: true, indexado: true }),
      f('FECHA_ENTREGA', { requerido: true }),
      p('ENTREGO', { descripcion: 'Usuario de Sistemas que autorizó' }),
      mon('MONTO_PAGARE'),
      t('MONTO_LETRA'),
      t('PLANTILLA_VERSION'),
      url('PDF_GENERADO'), url('WEBP_GENERADO'), url('ESCANEO_FIRMADO'),
      fh('FECHA_FIRMA'),
      fh('FECHA_LIBERACION', { descripcion: 'Al devolver el equipo' }),
      b('MIGRADA', { descripcion: 'Viene de MOVIMIENTO_DE_ACTIVOS' }),
    ],
  },
  {
    nombre: 'INCIDENTES', grupo: 'Inventario',
    descripcion: 'Daño, extravío, robo o falla de un activo. Evidencias en EVIDENCIAS.',
    titulo: { nombre: 'FOLIO', unico: true, descripcion: 'INC-2026-000045' },
    columnas: [
      bus('ACTIVO', 'ACTIVOS', { requerido: true, indexado: true }),
      p('PERSONA', { indexado: true }),
      bus('CARTA', 'CARTAS_RESPONSIVAS'),
      op('TIPO', ESTATUS.tipoIncidente, { requerido: true }),
      op('ESTATUS', ESTATUS.incidente, { requerido: true, indexado: true }),
      f('FECHA_INCIDENTE', { requerido: true }),
      ml('DESCRIPCION', { requerido: true }),
      op('RESPONSABILIDAD', ESTATUS.responsabilidad),
      mon('COSTO'),
      p('REPORTO'),
      p('CERRO'),
      fh('FECHA_CIERRE'),
      ml('RESOLUCION'),
    ],
  },
  {
    nombre: 'MOVIMIENTOS_ACTIVOS', grupo: 'Historial',
    descripcion: 'Historial de cada activo. Solo se agregan filas.',
    titulo: { nombre: 'FOLIO', unico: true, descripcion: 'MOV-2026-000901' },
    columnas: [
      bus('ACTIVO', 'ACTIVOS', { requerido: true, indexado: true }),
      op('TIPO_MOVIMIENTO', ESTATUS.movimiento, { requerido: true, indexado: true }),
      p('PERSONA', { indexado: true }),
      op('ESTATUS_ANTERIOR', ESTATUS.activo),
      op('ESTATUS_NUEVO', ESTATUS.activo),
      op('CONDICION', ESTATUS.condicion),
      bus('ALTA', 'ALTAS'),
      bus('BAJA', 'BAJAS'),
      bus('CARTA', 'CARTAS_RESPONSIVAS'),
      bus('INCIDENTE', 'INCIDENTES'),
      fh('FECHA', { requerido: true, indexado: true }),
      p('REALIZO'),
      ml('COMENTARIOS'),
    ],
  },

  // ───────────── Servicio y auditoría ─────────────
  {
    nombre: 'PROVISION_COLA', grupo: 'Servicio',
    descripcion: 'Trabajo para el contenedor "provision" (permisos de aplicación + PowerShell de Exchange).',
    titulo: { nombre: 'CLAVE', unico: true, descripcion: 'Idempotencia: <FOLIO>:<ACCION>' },
    columnas: [
      bus('ALTA', 'ALTAS', { indexado: true }),
      bus('BAJA', 'BAJAS', { indexado: true }),
      op('ACCION', ESTATUS.accionCola, { requerido: true }),
      op('ESTATUS', ESTATUS.cola, { requerido: true, indexado: true }),
      num('ORDEN', { descripcion: 'Secuencia dentro del folio' }),
      fh('FECHA_PROGRAMADA', { indexado: true, descripcion: 'No se ejecuta antes (bajas: fecha efectiva)' }),
      num('INTENTOS'),
      fh('BLOQUEO_HASTA', { descripcion: 'Evita que dos ciclos tomen el mismo trabajo' }),
      ml('PARAMETROS', { descripcion: 'JSON de entrada (sin secretos)' }),
      ml('RESULTADO', { descripcion: 'JSON de salida. Nunca contraseñas' }),
      ml('ULTIMO_ERROR'),
      p('SOLICITO'),
      fh('FECHA_TERMINO'),
    ],
  },
  {
    nombre: 'BITACORA', grupo: 'Historial',
    descripcion: 'Registro de acciones de la app y del servicio, incluidas las consultas de PIN y contraseñas.',
    titulo: { nombre: 'FOLIO_REF', descripcion: 'Folio del registro afectado' },
    columnas: [
      op('ENTIDAD', ['ALTA', 'BAJA', 'ACTIVO', 'CARTA', 'INCIDENTE', 'PROVISION', 'CATALOGO', 'LOTE', 'CONFIG', 'SECRETO'], { requerido: true, indexado: true }),
      t('ACCION', { requerido: true }),
      ml('DETALLE', { descripcion: 'JSON: antes/después (sin secretos)' }),
      t('USUARIO_CORREO', { indexado: true }),
      op('ORIGEN', ['APP', 'SERVICIO'], { requerido: true }),
      fh('FECHA', { requerido: true, indexado: true }),
    ],
  },

  // ───────────── Bibliotecas ─────────────
  {
    nombre: 'EXPEDIENTES', grupo: 'Biblioteca', plantilla: 'biblioteca',
    descripcion: 'INE, cartas (PDF/WEBP), escaneos firmados, firmas de correo. Carpetas <EMPRESA>/<NUMERO_EMPLEADO>. Se conserva indefinidamente.',
    columnas: [
      bus('ALTA', 'ALTAS', { indexado: true }),
      bus('BAJA', 'BAJAS'),
      num('NUMERO_EMPLEADO', { indexado: true }),
      op('TIPO_DOCUMENTO', ESTATUS.documento, { indexado: true }),
      t('FOLIO_REF', { indexado: true }),
    ],
  },
  {
    nombre: 'EVIDENCIAS', grupo: 'Biblioteca', plantilla: 'biblioteca',
    descripcion: 'Fotos del estado del equipo al entregar, recibir o en un incidente.',
    columnas: [
      bus('ACTIVO', 'ACTIVOS', { indexado: true }),
      bus('INCIDENTE', 'INCIDENTES', { indexado: true }),
      bus('MOVIMIENTO', 'MOVIMIENTOS_ACTIVOS'),
      op('MOMENTO', ['ENTREGA', 'DEVOLUCION', 'INCIDENTE', 'REPARACION']),
    ],
  },
  {
    nombre: 'PLANTILLAS', grupo: 'Biblioteca', plantilla: 'biblioteca',
    descripcion: 'Plantillas HTML (cartas, firma, correo de bienvenida, manual), fondos y fuentes. Versiones de SharePoint.',
    columnas: [
      op('USO', ['CARTA', 'FIRMA', 'CORREO', 'MANUAL', 'RECURSO'], { requerido: true }),
      t('VERSION'),
      activo(),
    ],
  },
]

// ───────────── Ajustes de SharePoint por lista ─────────────
// Los aplica Diagnóstico → Configurar sitio (SharePoint REST). Administradores: Editar en todas
// (incluye "invalidar comportamiento de lista", necesario para ver toda la BITACORA).
// Capital Humano: según `ch`. Propietarios del sitio: Control total. Nadie más tiene acceso.
const BASE = { ch: 'ninguno', adjuntos: false, versiones: 50, ocultarBusqueda: true }
export const AJUSTES = {
  CONFIG_ALTAS: { ...BASE, ch: 'leer', vista: ['LinkTitle', 'VALOR', 'Modified', 'Editor'] },
  CAT_LICENCIAS: { ...BASE, ch: 'leer', ocultarBusqueda: false, vista: ['LinkTitle', 'NOMBRE_COMERCIAL', 'SKU_ID', 'PERFIL_SUGERIDO', 'ACTIVO'] },
  CAT_TIPOS_ACTIVO: { ...BASE, ch: 'leer', ocultarBusqueda: false, vista: ['LinkTitle', 'NOMBRE_CARTA', 'PREFIJO_FOLIO', 'CAMPOS_REQUERIDOS', 'REQUIERE_PAGARE', 'TIENE_PIN', 'ACTIVO'] },
  LOTES_CARGA: { ...BASE, ch: 'colaborar', vista: ['LinkTitle', 'TIPO_CARGA', 'ESTATUS', 'TOTAL', 'VALIDOS', 'CON_ERROR', 'Created', 'Author'] },
  ALTAS: { ...BASE, ch: 'colaborar', vista: ['LinkTitle', 'NUMERO_EMPLEADO', 'NOMBRE_COMPLETO', 'EMPRESA', 'PUESTO', 'TIPO_PERFIL', 'FECHA_INGRESO', 'ESTATUS', 'CORREO_ASIGNADO'] },
  BAJAS: { ...BASE, ch: 'colaborar', vista: ['LinkTitle', 'PERSONA', 'NUMERO_EMPLEADO', 'FECHA_EFECTIVA', 'MOTIVO', 'ESTATUS'] },
  ACTIVOS: { ...BASE, vista: ['LinkTitle', 'TIPO', 'MARCA', 'MODELO', 'NUMERO_SERIE', 'ESTATUS', 'PERSONA_ASIGNADA', 'EMPRESA', 'FECHA_ASIGNACION'] },
  CARTAS_RESPONSIVAS: { ...BASE, vista: ['LinkTitle', 'NOMBRE_RECIBE', 'ACTIVO', 'ESTATUS', 'FECHA_ENTREGA', 'ESCANEO_FIRMADO', 'MIGRADA'] },
  INCIDENTES: { ...BASE, vista: ['LinkTitle', 'ACTIVO', 'PERSONA', 'TIPO', 'ESTATUS', 'FECHA_INCIDENTE', 'COSTO'] },
  MOVIMIENTOS_ACTIVOS: { ...BASE, vista: ['LinkTitle', 'FECHA', 'ACTIVO', 'TIPO_MOVIMIENTO', 'PERSONA', 'ESTATUS_ANTERIOR', 'ESTATUS_NUEVO', 'REALIZO'] },
  PROVISION_COLA: { ...BASE, versiones: 0, vista: ['LinkTitle', 'ACCION', 'ESTATUS', 'FECHA_PROGRAMADA', 'INTENTOS', 'ULTIMO_ERROR', 'Modified'] },
  // Capital Humano agrega y solo ve/edita lo suyo; los administradores (Editar) ven todo.
  BITACORA: { ...BASE, ch: 'colaborar', versiones: 0, soloPropios: true, vista: ['LinkTitle', 'FECHA', 'ENTIDAD', 'ACCION', 'USUARIO_CORREO', 'ORIGEN'] },
  EXPEDIENTES: { ...BASE, ch: 'colaborar', vista: ['DocIcon', 'LinkFilename', 'TIPO_DOCUMENTO', 'FOLIO_REF', 'NUMERO_EMPLEADO', 'ALTA', 'Modified', 'Editor'] },
  EVIDENCIAS: { ...BASE, vista: ['DocIcon', 'LinkFilename', 'ACTIVO', 'INCIDENTE', 'MOMENTO', 'Modified', 'Editor'] },
  PLANTILLAS: { ...BASE, ch: 'leer', vista: ['DocIcon', 'LinkFilename', 'USO', 'VERSION', 'ACTIVO', 'Modified', 'Editor'] },
}

// Validación del esquema (la corre crear-listas.mjs antes de tocar SharePoint).
export function validarEsquema(listas = LISTAS) {
  const errores = []
  const nombres = new Set([...listas.map((l) => l.nombre), ...Object.keys(EXTERNAS)])
  const reservados = new Set(['TITLE', 'ID', 'CREATED', 'MODIFIED', 'AUTHOR', 'EDITOR', 'NAME', 'ATTACHMENTS', 'CONTENTTYPE'])
  for (const l of listas) {
    const vistos = new Set()
    if (Object.hasOwn(EXTERNAS, l.nombre)) errores.push(`${l.nombre}: choca con una lista externa`)
    if (l.titulo && l.plantilla === 'biblioteca') errores.push(`${l.nombre}: las bibliotecas no usan Title como llave`)
    for (const c of l.columnas) {
      const k = c.nombre.toUpperCase()
      if (vistos.has(k)) errores.push(`${l.nombre}.${c.nombre}: duplicada`)
      vistos.add(k)
      if (reservados.has(k)) errores.push(`${l.nombre}.${c.nombre}: nombre reservado`)
      if (!/^[A-Z][A-Z0-9_]{0,31}$/.test(c.nombre)) errores.push(`${l.nombre}.${c.nombre}: usar MAYUSCULAS, digitos y _ (max 32)`)
      if (c.tipo === 'busqueda' && !nombres.has(c.lista)) errores.push(`${l.nombre}.${c.nombre}: lista ${c.lista} no existe`)
      if (c.multiple && (c.indexado || c.unico)) errores.push(`${l.nombre}.${c.nombre}: una columna multiple no se indexa`)
      if (c.tipo === 'multilinea' && (c.indexado || c.unico)) errores.push(`${l.nombre}.${c.nombre}: multilinea no se indexa`)
      if (c.tipo === 'opcion' && !c.opciones?.length) errores.push(`${l.nombre}.${c.nombre}: sin opciones`)
    }
    const aj = AJUSTES[l.nombre]
    if (!aj) errores.push(`${l.nombre}: sin AJUSTES`)
    else for (const v of aj.vista) {
      if (!['LinkTitle', 'LinkFilename', 'DocIcon', 'Modified', 'Editor', 'Created', 'Author'].includes(v) && !vistos.has(v)) errores.push(`${l.nombre}: vista con columna desconocida ${v}`)
    }
    const indices = l.columnas.filter((c) => c.indexado || c.unico).length + (l.titulo?.unico ? 1 : 0)
    if (indices > 20) errores.push(`${l.nombre}: ${indices} indices (max 20)`)
  }
  return errores
}

// Traducción de una columna del esquema a columnDefinition de Microsoft Graph.
// idsListas: Map nombreLógico → id de lista (para búsquedas).
export function definicionColumna(c, idsListas) {
  const d = {
    name: c.nombre,
    displayName: c.nombre,
    description: c.descripcion ?? '',
    required: !!c.requerido,
    indexed: !!(c.indexado || c.unico),
    enforceUniqueValues: !!c.unico,
  }
  switch (c.tipo) {
    case 'texto': d.text = { allowMultipleLines: false, maxLength: c.max ?? 255 }; break
    case 'multilinea': d.text = { allowMultipleLines: true, linesForEditing: 6, textType: 'plain' }; break
    case 'numero': d.number = { decimalPlaces: 'none', minimum: 0 }; break
    case 'moneda': d.currency = { locale: 'es-MX' }; break
    case 'opcion': d.choice = { allowTextEntry: false, choices: c.opciones, displayAs: 'dropDownMenu' }; break
    case 'fecha': d.dateTime = { format: 'dateOnly', displayAs: 'standard' }; break
    case 'fechaHora': d.dateTime = { format: 'dateTime', displayAs: 'standard' }; break
    case 'booleano': d.boolean = {}; d.defaultValue = { value: '0' }; break
    case 'persona': d.personOrGroup = { allowMultipleSelection: false, chooseFromType: 'peopleOnly' }; break
    case 'enlace': d.hyperlinkOrPicture = { isPicture: false }; break
    case 'busqueda': {
      const listId = idsListas?.get(c.lista)
      d.lookup = { listId: listId ?? `<${c.lista}>`, columnName: EXTERNAS[c.lista]?.columna ?? 'Title', allowMultipleValues: !!c.multiple }
      break
    }
    default: throw new Error(`Tipo desconocido: ${c.tipo}`)
  }
  return d
}
