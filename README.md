# Altas y Activos · Grupo MAFA

App web (PWA) para altas y bajas de personal, inventario de equipo y cartas responsivas.
Stack: Ionic 9 + React 19 + React Router 6 + TypeScript 5.9 + Vite 8 + MSAL Browser 4, datos en SharePoint Online (sitio Sistemas) vía Microsoft Graph.
Especificación completa: documento `modulo-altas-activos.md` del proyecto.

## Fase 1 (esta versión)

| Pantalla | Perfil | Qué hace |
|---|---|---|
| Inicio | Todos | Indicadores del inventario (Administrador) o bienvenida (Capital Humano) |
| Activos | Administrador | Buscar y filtrar, alta de activos con validación por tipo, detalle con cartas e historial, asignar, devolver, reparación, extravío, robo y baja. Cada cambio deja un movimiento y una entrada en BITACORA |
| Reportes | Administrador | Excel: inventario, resumen por tipo y empresa, asignaciones por persona, movimientos por periodo |
| Catálogos | Administrador | Tipos de activo (con "Sugeridos") y licencias (con lectura del tenant) |
| Perfiles | Administrador | Agregar, editar o quitar a quién tiene Administrador o un rol secundario (Capital Humano). Se suman a los roles de Entra ID. Nadie puede quitarse a sí mismo Administrador si no lo tiene por Entra ID |
| Migración | Administrador | CATALOGO_DE_ACTIVOS + MOVIMIENTO_DE_ACTIVOS → ACTIVOS, MOVIMIENTOS_ACTIVOS y CARTAS_RESPONSIVAS, con homologación de valores, vista previa en Excel y copia de los escaneos a EXPEDIENTES |
| Firmas de correo (temporal) | Administrador | Firmas PNG en lote: elegir plantilla (integrada MAFA o personalizada), subir Excel o capturar a mano, revisar y corregir en tabla, vista previa y descarga en ZIP. Editor de plantillas: fondo propio, fuentes propias, textos que se arrastran. Las plantillas se guardan en PLANTILLAS/firmas |
| Diagnóstico | Administrador | Revisa y configura el sitio en 5 pasos: estructura (listas y columnas), Title e índices, ajustes de lista, vistas y permisos (grupos de SharePoint y permisos únicos por lista). Se puede repetir: solo cambia lo que no coincide |

Pendiente para fases siguientes: altas y bajas de personal, carga masiva, resto del panel de configuración (buzón de avisos, opciones de bajas, grupos), generación de cartas, contenedor de aprovisionamiento, PIN cifrado, incidentes.

## Puesta en marcha

1. **Registro de app (SPA)** en Entra ID
   - URIs de redirección: `http://localhost:8080`, `http://localhost:5173` y la URL `https://` de producción.
   - Permisos delegados de Graph: `User.Read`, `User.ReadBasic.All`, `Sites.ReadWrite.All`; SharePoint: `AllSites.Write`.
   - Con consentimiento de administrador, se piden solo al usarlos: Graph `Sites.Manage.All` (crear listas) y `Organization.Read.All` (licencias del tenant); SharePoint `AllSites.FullControl` (Configurar sitio y sincronizar grupos desde Perfiles).
   - App roles: `Administrador` y los secundarios (hoy `CapitalHumano`). Basta con asignar Administrador en Entra ID a una o dos personas (*Aplicaciones empresariales → Usuarios y grupos*); el resto se gestiona en la pantalla Perfiles.
2. **Configuración:** copiar `src/config.ejemplo.js` a `src/config.js` y llenar `msal`, `sharepoint` y, si las listas existentes se llaman distinto, `externas` (EMPRESAS, PUESTOS, PROYECTOS).
3. **Sitio:** en la app, *Diagnóstico → Configurar sitio* con los 5 pasos marcados. Quien lo ejecute debe ser **propietario del sitio Sistemas**. Crea todo lo de `src/esquema/esquemaListas.js`:
   - listas, bibliotecas y columnas;
   - Title con el nombre del esquema (FOLIO, CLAVE…) y valores únicos, e índices;
   - versiones (50), sin datos adjuntos, fuera de la búsqueda, y en BITACORA "cada quien ve y edita solo lo suyo";
   - vista predeterminada con las columnas útiles, lo más reciente primero;
   - grupos `Altas y Activos - Administradores` y `Altas y Activos - Capital Humano`, herencia rota en cada lista y permisos: propietarios del sitio Control total, Administradores Editar, Capital Humano Colaborar o Leer según la lista (sección 8 de la especificación). Nadie más ve estas listas.
   Al terminar todo debe salir en OK. Si algo queda con aviso, el detalle dice qué ajustar.
   El script `npm run listas:crear` (permisos de aplicación) solo crea listas y columnas; lo demás requiere la app.
4. **Catálogos:** *Catálogos → Sugeridos* crea los 12 tipos acordados. *Licencias → Del tenant* para agregarlas.
5. **Migración:** *Migración → Leer → homologar → Vista previa (descargar Excel y revisar) → Migrar*. Se puede repetir: lo ya migrado se omite. Las listas anteriores no se modifican; dejarlas en solo lectura al terminar.
6. **Perfiles:** en *Perfiles*, agregar a los administradores y a Capital Humano. Cada cambio también los agrega o quita de los grupos de SharePoint, que son los que dan acceso real a las listas. Quien solo tenga el rol en Entra ID y no esté en Perfiles no tendrá acceso a las listas: agrégalo también en Perfiles.

## Firmas de correo (temporal)

- Plantilla integrada **Grupo MAFA 2026**: fondo extraído del `.ai` (`public/firmas/mafa/fondo.png`) y posiciones medidas del diseño. Fuentes libres (`public/fuentes`, SIL OFL): D-DIN para el nombre y Roboto Condensed para puesto y teléfonos, en lugar de DIN Alternate y Dax Condensed (licencia comercial). Si tienen las originales, súbelas en una plantilla personalizada.
- Excel: botón *Plantilla Excel* (columnas NOMBRE, PUESTO, TELEFONO_DIRECTO, TELEFONO_MOVIL, CORREO, EXTRA, ARCHIVO). También acepta encabezados como NOMBRE COMPLETO, CELULAR o MOVIL.
- Reglas: teléfonos de 10 dígitos → `+52 442 123 4567`; si falta uno se omite y se centra el otro; textos largos se reducen hasta 60 % para caber; "Nombre Propio" respeta conectores (de, la, y…) y siglas (TI, RRHH, SHE…).
- Salida: PNG de 1200 px (configurable por plantilla); en Outlook se ajusta a 600 px para verse nítido.
- Todo se genera en el navegador; no requiere el contenedor de aprovisionamiento. En la fase 3 el contenedor usará la misma plantilla para las altas nuevas.
- **Versión local** (`npm run build:firmas` → `dist-firmas/Firmas_MAFA.html`): un solo archivo HTML que se abre con doble clic en Chrome o Edge, sin inicio de sesión, sin SharePoint y sin internet. Trae el fondo MAFA y las fuentes embebidos. Las plantillas personalizadas se guardan en ese navegador (IndexedDB); con *Exportar* se descargan como .zip y con *Importar* se cargan en otra computadora o en la app.

## Desarrollo

```bash
npm install
npm run dev          # Vite en 5173 (requiere config.js y tenant)
npm run prueba       # Vite con Graph/SharePoint emulados en memoria y sesión de prueba (sin tenant)
npm run build        # tsc --noEmit && vite build
```

En `npm run prueba` el perfil se cambia en la consola del navegador:
`localStorage.setItem('prueba.roles', 'CapitalHumano')` (vacío = sin acceso; por defecto `Administrador`) y recargar.

## Docker

```bash
docker compose up -d --build                 # web en :8080, logs en ./logs
docker compose --profile dev up dev          # Vite en :5173
```

El build falla a propósito si falta `src/config.js`.

## Estructura

```
src/
  config.js / config.d.ts   configuración (no se entrega config.js)
  esquema/esquemaListas.js   esquema de listas (lo usan la app y el script)
  auth/                      MSAL
  services/                  sesión y permisos, Graph, SharePoint REST, flujos, reportes, migración, diagnóstico
  repos/                     acceso a datos (se reemplaza por la API C# en el ERP)
  pages/ components/ hooks/ utils/ theme/
server/                      Node sin dependencias (estáticos, /api/log, /salud)
scripts/listas/              creación de listas por línea de comandos
pruebas/                     emulador para probar sin tenant
```
# TARJETA_PRESENTACION
# TARJETAS_PRESENTACION
# TARJETAS_PRESENTACION
