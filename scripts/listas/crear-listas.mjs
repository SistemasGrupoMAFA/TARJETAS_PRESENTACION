#!/usr/bin/env node
// Solo estructura (listas y columnas) con permisos de aplicación. Para Title, índices, ajustes, vistas y
// permisos usa la app: Diagnóstico → Configurar sitio (SharePoint REST con el usuario propietario del sitio).
// Crea o completa en SharePoint las listas del módulo "Altas y Activos" a partir de
// src/esquema/esquemaListas.js (el mismo esquema que usa la pantalla Diagnóstico). Es idempotente: si una lista o columna ya existe, la deja igual.
// Nunca borra ni modifica columnas existentes (solo agrega y ajusta Title).
//
// Uso:
//   node crear-listas.mjs --plan      muestra lo que haría, sin conectarse
//   node crear-listas.mjs --doc       imprime el diccionario de datos en Markdown
//   node crear-listas.mjs             crea lo que falte
//
// Variables (.env junto al script o del entorno):
//   TENANT_ID, CLIENT_ID, CLIENT_SECRET
//   SITIO=grupomafa.sharepoint.com:/sites/Sistemas
//   LISTA_EMPRESAS, LISTA_PUESTOS, LISTA_PROYECTOS (y COLUMNA_*): listas existentes que
//   solo se usan como destino de búsquedas. El script nunca las crea ni las modifica.
// Permiso de aplicación requerido: Sites.Manage.All, o Sites.Selected con rol "manage"
// sobre el sitio (recomendado).
// Node 22, sin dependencias.

import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import { LISTAS, EXTERNAS, validarEsquema, configurarExternas, definicionColumna } from '../../src/esquema/esquemaListas.js'

try { process.loadEnvFile(join(dirname(fileURLToPath(import.meta.url)), '.env')) } catch { /* opcional */ }
const env = process.env
configurarExternas({
  EMPRESAS: { lista: env.LISTA_EMPRESAS, columna: env.COLUMNA_EMPRESAS },
  PUESTOS: { lista: env.LISTA_PUESTOS, columna: env.COLUMNA_PUESTOS },
  PROYECTOS: { lista: env.LISTA_PROYECTOS, columna: env.COLUMNA_PROYECTOS },
})

const args = new Set(process.argv.slice(2))
const GRAPH = 'https://graph.microsoft.com/v1.0'

const TIPOS_DOC = {
  texto: 'Texto', multilinea: 'Texto multilínea', numero: 'Número', moneda: 'Moneda',
  opcion: 'Opción', fecha: 'Fecha', fechaHora: 'Fecha y hora', booleano: 'Sí/No',
  persona: 'Persona', busqueda: 'Búsqueda', enlace: 'Hipervínculo',
}

function definicion(c, ids) {
  if (c.tipo === 'busqueda' && !ids.get(c.lista) && !args.has('--plan')) throw new Error(`Sin id para la lista ${c.lista}`)
  return definicionColumna(c, ids)
}

// ───────────── Graph con client credentials ─────────────
let token = null
async function obtenerToken() {
  const { TENANT_ID, CLIENT_ID, CLIENT_SECRET } = process.env
  if (!TENANT_ID || !CLIENT_ID || !CLIENT_SECRET) throw new Error('Faltan TENANT_ID, CLIENT_ID o CLIENT_SECRET')
  const r = await fetch(`https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'client_credentials', client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
      scope: 'https://graph.microsoft.com/.default',
    }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(`Token: ${j.error_description ?? r.status}`)
  token = j.access_token
}

async function graph(ruta, { method = 'GET', body } = {}) {
  for (let intento = 1; ; intento++) {
    const r = await fetch(ruta.startsWith('http') ? ruta : GRAPH + ruta, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    if ((r.status === 429 || r.status === 503) && intento < 5) {
      const espera = Number(r.headers.get('Retry-After') ?? 2 ** intento)
      await new Promise((ok) => setTimeout(ok, espera * 1000))
      continue
    }
    if (r.status === 204) return null
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(`${method} ${ruta} → ${r.status}: ${j.error?.message ?? ''}`)
    return j
  }
}

async function todo(ruta) {
  const salida = []
  for (let url = ruta; url; ) {
    const j = await graph(url)
    salida.push(...j.value)
    url = j['@odata.nextLink']
  }
  return salida
}

// ───────────── Modos ─────────────
function imprimirDoc() {
  const grupos = [...new Set(LISTAS.map((l) => l.grupo))]
  for (const g of grupos) {
    for (const l of LISTAS.filter((x) => x.grupo === g)) {
      console.log(`### ${l.nombre} (${g})\n\n${l.descripcion}\n`)
      console.log('| Columna | Tipo | Req. | Índice | Notas |\n|---|---|---|---|---|')
      if (l.titulo) {
        console.log(`| ${l.titulo.nombre} (Title) | Texto | ✅ | ${l.titulo.unico ? 'Único' : ''} | ${l.titulo.descripcion ?? ''} |`)
      }
      for (const c of l.columnas) {
        const ext = EXTERNAS[c.lista] ? ' (existente)' : ''
        const tipo = c.tipo === 'busqueda' ? `Búsqueda → ${c.lista}${ext}${c.multiple ? ' (múltiple)' : ''}` : TIPOS_DOC[c.tipo]
        const notas = c.tipo === 'opcion' ? c.opciones.join(', ') : (c.descripcion ?? '')
        console.log(`| ${c.nombre} | ${tipo} | ${c.requerido ? '✅' : ''} | ${c.unico ? 'Único' : c.indexado ? 'Sí' : ''} | ${notas} |`)
      }
      console.log('')
    }
  }
}

function imprimirPlan() {
  for (const [k, v] of Object.entries(EXTERNAS)) console.log(`🔗 ${k.padEnd(20)} existente: "${v.lista}" (muestra ${v.columna}), solo lectura`)
  for (const l of LISTAS) {
    const busquedas = l.columnas.filter((c) => c.tipo === 'busqueda').map((c) => c.lista)
    console.log(`${l.plantilla === 'biblioteca' ? '📁' : '📋'} ${l.nombre.padEnd(20)} ${String(l.columnas.length).padStart(2)} columnas` +
      (l.titulo ? `  Title→${l.titulo.nombre}${l.titulo.unico ? ' (único)' : ''}` : '') +
      (busquedas.length ? `  ⇢ ${[...new Set(busquedas)].join(', ')}` : ''))
    for (const c of l.columnas) definicion(c, new Map()) // valida la traducción
  }
  console.log(`\n${LISTAS.length} listas/bibliotecas, ${LISTAS.reduce((s, l) => s + l.columnas.length, 0)} columnas.`)
}

async function crear() {
  const sitio = process.env.SITIO ?? 'grupomafa.sharepoint.com:/sites/Sistemas'
  await obtenerToken()
  const { id: siteId, webUrl } = await graph(`/sites/${sitio}`)
  console.log(`Sitio: ${webUrl}`)

  // 1) Listas (todas primero, para tener los ids de las búsquedas)
  const existentes = await todo(`/sites/${siteId}/lists?$select=id,displayName`)
  const porTitulo = new Map(existentes.map((l) => [l.displayName, l.id]))
  const ids = new Map()
  for (const [k, v] of Object.entries(EXTERNAS)) {
    if (!porTitulo.has(v.lista)) throw new Error(`No existe la lista "${v.lista}" (${k}). Configura LISTA_${k} en .env`)
    ids.set(k, porTitulo.get(v.lista))
    console.log(`🔗 ${k} → ${v.lista}`)
  }
  for (const l of LISTAS) if (porTitulo.has(l.nombre)) ids.set(l.nombre, porTitulo.get(l.nombre))
  for (const l of LISTAS) {
    if (ids.has(l.nombre)) { console.log(`= ${l.nombre}`); continue }  // ya existe: no se toca
    const nueva = await graph(`/sites/${siteId}/lists`, {
      method: 'POST',
      body: { displayName: l.nombre, description: l.descripcion, list: { template: l.plantilla === 'biblioteca' ? 'documentLibrary' : 'genericList' } },
    })
    ids.set(l.nombre, nueva.id)
    console.log(`+ ${l.nombre}`)
  }

  // 2) Columnas y Title
  for (const l of LISTAS) {
    const listId = ids.get(l.nombre)
    const cols = await todo(`/sites/${siteId}/lists/${listId}/columns?$select=id,name,displayName,indexed,enforceUniqueValues`)
    const porNombre = new Map(cols.map((c) => [c.name.toUpperCase(), c]))

    if (l.titulo) {
      const title = porNombre.get('TITLE')
      const cambios = {}
      if (title.displayName !== l.titulo.nombre) cambios.displayName = l.titulo.nombre
      if (l.titulo.unico && !title.enforceUniqueValues) Object.assign(cambios, { indexed: true, enforceUniqueValues: true })
      if (Object.keys(cambios).length) {
        try {
          await graph(`/sites/${siteId}/lists/${listId}/columns/${title.id}`, { method: 'PATCH', body: cambios })
          console.log(`  ~ ${l.nombre}.Title → ${l.titulo.nombre}${cambios.enforceUniqueValues ? ' (único)' : ''}`)
        } catch (e) {
          console.warn(`  ! ${l.nombre}.Title: ${e.message}. Ajustarlo a mano en Configuración de lista.`)
        }
      }
    }

    for (const c of l.columnas) {
      if (porNombre.has(c.nombre.toUpperCase())) continue
      try {
        await graph(`/sites/${siteId}/lists/${listId}/columns`, { method: 'POST', body: definicion(c, ids) })
        console.log(`  + ${l.nombre}.${c.nombre}`)
      } catch (e) {
        console.error(`  ✗ ${l.nombre}.${c.nombre}: ${e.message}`)
        process.exitCode = 1
      }
    }
  }
  console.log(process.exitCode ? '\nTerminó con errores (ver ✗). Volver a ejecutar es seguro.' : '\nListo.')
}

// ───────────── Main ─────────────
const errores = validarEsquema()
if (errores.length) {
  console.error('Esquema inválido:\n- ' + errores.join('\n- '))
  process.exit(1)
}
if (args.has('--doc')) imprimirDoc()
else if (args.has('--plan')) imprimirPlan()
else await crear().catch((e) => { console.error(e.message); process.exit(1) })
