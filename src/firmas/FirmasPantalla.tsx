// Firmas de correo en lote: plantilla + Excel → PNG en un ZIP. La usan la app (SharePoint) y la versión local (navegador).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  IonButton, IonIcon, IonBadge, IonNote, IonProgressBar, IonInput, IonModal, IonHeader, IonToolbar, IonTitle,
  IonButtons, IonContent, useIonAlert,
} from '@ionic/react'
import {
  cloudUploadOutline, downloadOutline, addOutline, createOutline, copyOutline, trashOutline, imageOutline,
  personAddOutline, eyeOutline, closeOutline, shareOutline, folderOpenOutline,
} from 'ionicons/icons'
import Pagina from '../components/Pagina'
import EditorPlantilla from './EditorPlantilla'
import { useCargar } from '../hooks/useCargar'
import { generarPng, prepararFuentes, cargarImagen } from './render'
import { descargarPlantillaExcel, leerExcel, validar, type FilaExcel } from './excel'
import { descargarZip } from './zip'
import { exportarPlantilla, importarPlantilla } from './paquete'
import { CAMPOS, DATOS_EJEMPLO, PLANTILLA_MAFA, nuevoId, type Plantilla, type Campo } from './modelo'
import type { Almacen, ArchivosPlantilla } from './almacen'
import { descargarBlob } from '../services/descargas'
import { aviso, avisoError } from '../services/ui'

const camposDe = (p: Plantilla): Set<Campo> => new Set(p.elementos.flatMap((e) => (e.tipo === 'texto' ? [e.campo] : e.partes.map((x) => x.campo))))

interface Props {
  almacen: Almacen
  /** Registro de auditoría (la app escribe en BITACORA; la versión local no) */
  registrar?: (accion: string, detalle: Record<string, unknown>) => Promise<void>
  subtitulo?: string
}

export default function FirmasPantalla({ almacen, registrar, subtitulo = 'Temporal · en lote desde Excel' }: Props) {
  const { datos, cargando, recargar } = useCargar(() => almacen.listar(), [almacen])
  const [idSel, setIdSel] = useState(PLANTILLA_MAFA.id)
  const [editar, setEditar] = useState<Plantilla | null>(null)
  const [archivosEditar, setArchivosEditar] = useState<ArchivosPlantilla | undefined>(undefined)
  const importar = useRef<HTMLInputElement>(null)
  const [filas, setFilas] = useState<FilaExcel[]>([])
  const [vista, setVista] = useState<string | null>(null)        // URL de la vista previa grande
  const [vistaFila, setVistaFila] = useState<number | null>(null)
  const [avisosVista, setAvisosVista] = useState<string[]>([])
  const [miniaturas, setMiniaturas] = useState<Record<string, string>>({})
  const [avance, setAvance] = useState<{ hechos: number; total: number } | null>(null)
  const [ampliada, setAmpliada] = useState(false)
  const archivo = useRef<HTMLInputElement>(null)
  const [alerta] = useIonAlert()

  const plantillas = useMemo(() => datos?.plantillas ?? [PLANTILLA_MAFA], [datos])
  const p = plantillas.find((x) => x.id === idSel) ?? plantillas[0]
  const usados = useMemo(() => camposDe(p), [p])
  const columnas = CAMPOS.filter((c) => c.clave === 'nombre' || usados.has(c.clave))

  // Miniaturas de cada plantilla con datos de ejemplo
  useEffect(() => {
    let vigente = true
    ;(async () => {
      for (const t of plantillas) {
        if (miniaturas[t.id]) continue
        await prepararFuentes(t)
        const { blob } = await generarPng({ ...t, salidaAncho: 420 }, DATOS_EJEMPLO)
        if (!vigente) return
        const url = URL.createObjectURL(blob)
        setMiniaturas((m) => ({ ...m, [t.id]: url }))
      }
    })().catch(() => undefined)
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plantillas])

  // Vista previa grande de la fila elegida (o de ejemplo)
  useEffect(() => {
    let vigente = true
    const t = setTimeout(async () => {
      try {
        await prepararFuentes(p)
        const d = vistaFila != null && filas[vistaFila] ? filas[vistaFila].datos : DATOS_EJEMPLO
        const r = await generarPng(p, d)
        if (!vigente) return
        setVista((v) => { if (v) URL.revokeObjectURL(v); return URL.createObjectURL(r.blob) })
        setAvisosVista(r.avisos)
      } catch (e) { avisoError(e) }
    }, 250)
    return () => { vigente = false; clearTimeout(t) }
  }, [p, filas, vistaFila])

  async function subir(f: File) {
    try {
      const r = await leerExcel(f)
      setFilas(r.filas); setVistaFila(r.filas.length ? 0 : null)
      const mal = r.filas.filter((x) => x.errores.some((e) => e.startsWith('Falta'))).length
      aviso(`${r.filas.length} personas leídas${mal ? `, ${mal} sin nombre` : ''}`, mal ? 'error' : 'ok')
    } catch (e) { avisoError(e) }
  }

  const editarFila = (i: number, campo: Campo | 'archivo', v: string) =>
    setFilas((fs) => validar(fs.map((f, j) => (j === i ? { ...f, datos: { ...f.datos, [campo]: v } } : f))))

  const agregarFila = () => {
    setFilas((fs) => validar([...fs, { fila: (fs.at(-1)?.fila ?? 1) + 1, datos: { nombre: '', puesto: '', telefonoDirecto: '', telefonoMovil: '', correo: '', extra: '', archivo: '' }, errores: [], archivoFinal: '' }]))
    setVistaFila(filas.length)
  }

  const validas = filas.filter((f) => f.datos.nombre.trim())

  async function generarTodo() {
    if (!validas.length) return
    setAvance({ hechos: 0, total: validas.length })
    try {
      await prepararFuentes(p)
      await cargarImagen(p.fondoUrl ?? p.fondo)
      const archivos: { nombre: string; blob: Blob }[] = []
      for (const [i, f] of validas.entries()) {
        archivos.push({ nombre: f.archivoFinal, blob: (await generarPng(p, f.datos)).blob })
        setAvance({ hechos: i + 1, total: validas.length })
      }
      const leeme = [
        `Firmas generadas con la plantilla "${p.nombre}" (${p.salidaAncho} px de ancho).`,
        '',
        'Para Outlook: inserta la imagen en la firma y ajústala a la mitad de su ancho',
        `(${Math.round(p.salidaAncho / 2)} px) para que se vea nítida en pantallas de alta resolución.`,
      ].join('\r\n')
      archivos.push({ nombre: 'LEEME.txt', blob: new Blob([leeme], { type: 'text/plain' }) })
      await descargarZip(`Firmas_${p.id}_${new Date().toISOString().slice(0, 10)}.zip`, archivos)
      await registrar?.('GENERAR FIRMAS', { plantilla: p.id, total: validas.length }).catch(() => undefined)
      aviso(`${validas.length} firmas descargadas`)
    } catch (e) { avisoError(e) } finally { setAvance(null) }
  }

  async function una(f: FilaExcel) {
    try { descargarBlob((await generarPng(p, f.datos)).blob, f.archivoFinal) } catch (e) { avisoError(e) }
  }

  function duplicar(t: Plantilla) {
    const fondo = t.fondo.split('/').pop() ?? 'fondo.png'
    setEditar({ ...t, id: '', origen: 'local', fondo, nombre: `${t.nombre} (copia)`, elementos: t.elementos.map((e) => ({ ...e, id: nuevoId() })) })
  }

  function nuevaDesdeImagen(f: File) {
    const url = URL.createObjectURL(f)
    cargarImagen(url).then((img) => {
      const factor = img.naturalWidth / PLANTILLA_MAFA.ancho
      setEditar({
        ...PLANTILLA_MAFA, id: '', origen: 'local', nombre: f.name.replace(/\.[^.]+$/, ''), descripcion: '',
        fondo: `fondo.${(f.name.split('.').pop() ?? 'png').toLowerCase()}`, fondoUrl: url,
        ancho: img.naturalWidth, alto: img.naturalHeight, salidaAncho: Math.min(1200, img.naturalWidth),
        elementos: PLANTILLA_MAFA.elementos.map((e) => ({
          ...e, id: nuevoId(), x: Math.round(e.x * factor), y: Math.round(e.y * (img.naturalHeight / PLANTILLA_MAFA.alto)),
          tamano: Math.round(e.tamano * factor), anchoMax: Math.round(e.anchoMax * factor),
          ...(e.tipo === 'fila' ? { separador: { ...e.separador, alto: Math.round(e.separador.alto * factor), espacio: Math.round(e.separador.espacio * factor) } } : {}),
        })) as Plantilla['elementos'],
      })
    }).catch(avisoError)
  }

  async function abrirPaquete(f: File) {
    try {
      const r = await importarPlantilla(f, plantillas.map((t) => t.id))
      setArchivosEditar(r.archivos)
      setEditar(r.plantilla)
      aviso('Plantilla importada: revísala y presiona Guardar', 'info')
    } catch (e) { avisoError(e) }
  }

  function borrar(t: Plantilla) {
    void alerta({
      header: 'Eliminar plantilla', message: `Se borrará "${t.nombre}" de SharePoint para todos.`,
      buttons: ['Cancelar', { text: 'Eliminar', role: 'destructive', handler: () => {
        almacen.eliminar(t).then(() => { aviso('Plantilla eliminada'); setIdSel(PLANTILLA_MAFA.id); return recargar() }).catch(avisoError)
      } }],
    })
  }

  return (
    <Pagina titulo="Firmas de correo" subtitulo={subtitulo} cargando={cargando || !!avance} onRefrescar={recargar}>
      {/* 1. Plantilla */}
      <div className="panel">
        <div className="fila entre">
          <h3 style={{ margin: 0 }}>1. Plantilla</h3>
          <div className="fila">
            <IonButton fill="clear" size="small" onClick={() => importar.current?.click()}><IonIcon slot="start" icon={folderOpenOutline} />Importar</IonButton>
            <input ref={importar} type="file" accept=".zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void abrirPaquete(f); e.target.value = '' }} />
            <label className="boton-archivo"><IonIcon icon={imageOutline} /> Nueva desde imagen
              <input type="file" accept="image/png,image/jpeg" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) nuevaDesdeImagen(f); e.target.value = '' }} />
            </label>
          </div>
        </div>
        {datos?.aviso && <p className="error-texto chico">{datos.aviso}</p>}
        <div className="rejilla plantillas-firma">
          {plantillas.map((t) => (
            <div key={t.id} className={`tarjeta-plantilla ${t.id === p.id ? 'activa' : ''}`} onClick={() => setIdSel(t.id)}>
              {miniaturas[t.id] ? <img src={miniaturas[t.id]} alt={t.nombre} /> : <div className="miniatura-vacia" />}
              <div className="fila entre" style={{ marginTop: 6 }}>
                <div><strong>{t.nombre}</strong><div className="chico tenue">{t.origen === 'integrada' ? 'Integrada' : t.origen === 'sharepoint' ? 'SharePoint' : 'Guardada aquí'} · {t.salidaAncho} px</div></div>
                <div className="fila" onClick={(e) => e.stopPropagation()}>
                  {t.origen !== 'integrada' && <IonButton size="small" fill="clear" aria-label="Editar" onClick={() => setEditar(t)}><IonIcon icon={createOutline} /></IonButton>}
                  <IonButton size="small" fill="clear" aria-label="Duplicar" onClick={() => duplicar(t)}><IonIcon icon={copyOutline} /></IonButton>
                  <IonButton size="small" fill="clear" aria-label="Exportar" onClick={() => exportarPlantilla(t).catch(avisoError)}><IonIcon icon={shareOutline} /></IonButton>
                  {t.origen !== 'integrada' && <IonButton size="small" fill="clear" color="danger" aria-label="Eliminar" onClick={() => borrar(t)}><IonIcon icon={trashOutline} /></IonButton>}
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="chico tenue" style={{ marginBottom: 0 }}>
          Para una plantilla personalizada: "Nueva desde imagen" (sube el diseño sin textos) o duplica una existente, acomoda los textos y guárdala.
          Se guarda en {almacen.etiqueta}. "Exportar" la descarga como .zip e "Importar" la carga de nuevo.
        </p>
      </div>

      {/* 2. Personas */}
      <div className="panel ion-margin-top">
        <div className="fila entre">
          <h3 style={{ margin: 0 }}>2. Personas {filas.length > 0 && <span className="tenue chico">({validas.length} de {filas.length} listas)</span>}</h3>
          <div className="fila">
            <IonButton fill="outline" onClick={() => descargarPlantillaExcel().catch(avisoError)}><IonIcon slot="start" icon={downloadOutline} />Plantilla Excel</IonButton>
            <IonButton onClick={() => archivo.current?.click()}><IonIcon slot="start" icon={cloudUploadOutline} />Subir Excel</IonButton>
            <IonButton fill="clear" onClick={agregarFila}><IonIcon slot="start" icon={personAddOutline} />Agregar</IonButton>
            {filas.length > 0 && <IonButton fill="clear" color="medium" onClick={() => { setFilas([]); setVistaFila(null) }}>Limpiar</IonButton>}
            <input ref={archivo} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void subir(f); e.target.value = '' }} />
          </div>
        </div>
        {!filas.length && <IonNote>Descarga la plantilla de Excel, llénala y súbela; o agrega personas a mano.</IonNote>}
        {filas.length > 0 && (
          <div className="tabla-contenedor ion-margin-top">
            <table className="tabla tabla-firmas">
              <thead><tr><th>#</th>{columnas.map((c) => <th key={c.clave}>{c.etiqueta}{c.requerido ? ' *' : ''}</th>)}<th>Revisión</th><th></th></tr></thead>
              <tbody>
                {filas.map((f, i) => (
                  <tr key={i} className={vistaFila === i ? 'seleccionada' : ''}>
                    <td data-etiqueta="#">{i + 1}</td>
                    {columnas.map((c) => (
                      <td key={c.clave} data-etiqueta={c.etiqueta}>
                        <IonInput value={f.datos[c.clave]} onIonFocus={() => setVistaFila(i)} onIonInput={(e) => editarFila(i, c.clave, e.detail.value ?? '')} />
                      </td>
                    ))}
                    <td data-etiqueta="Revisión" className="chico" style={{ minWidth: 190 }}>
                      {f.errores.length ? f.errores.map((e) => <div key={e} className={e.startsWith('Falta') ? 'error-texto' : 'tenue'}>{e}</div>) : <IonBadge color="success">OK</IonBadge>}
                      <div className="tenue mono" style={{ wordBreak: 'break-all' }}>{f.archivoFinal}</div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <IonButton size="small" fill="clear" aria-label="Ver" onClick={() => { setVistaFila(i); setAmpliada(true) }}><IonIcon icon={eyeOutline} /></IonButton>
                      <IonButton size="small" fill="clear" aria-label="Descargar" disabled={!f.datos.nombre.trim()} onClick={() => una(f)}><IonIcon icon={downloadOutline} /></IonButton>
                      <IonButton size="small" fill="clear" color="danger" aria-label="Quitar" onClick={() => { setFilas((fs) => validar(fs.filter((_, j) => j !== i))); setVistaFila(null) }}><IonIcon icon={closeOutline} /></IonButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Vista previa y descarga */}
      <div className="panel ion-margin-top">
        <div className="fila entre">
          <h3 style={{ margin: 0 }}>3. Vista previa {vistaFila != null && filas[vistaFila] ? <span className="tenue chico">· {filas[vistaFila].datos.nombre || 'sin nombre'}</span> : <span className="tenue chico">· ejemplo</span>}</h3>
          <IonButton disabled={!validas.length || !!avance} onClick={generarTodo}>
            <IonIcon slot="start" icon={downloadOutline} />Descargar ZIP ({validas.length})
          </IonButton>
        </div>
        {avance && <><IonProgressBar value={avance.hechos / avance.total} /><p className="chico">{avance.hechos} de {avance.total}</p></>}
        {vista && <img src={vista} alt="Vista previa" className="vista-firma" onClick={() => setAmpliada(true)} />}
        {avisosVista.length > 0 && <p className="chico tenue">{avisosVista.join(' · ')}</p>}
        <p className="chico tenue">PNG de {p.salidaAncho} px de ancho. En Outlook se inserta como imagen y se ajusta a {Math.round(p.salidaAncho / 2)} px para que se vea nítida.</p>
      </div>

      <IonModal isOpen={ampliada} onDidDismiss={() => setAmpliada(false)} style={{ '--width': 'min(1300px, 100vw)' } as CSSProperties}>
        <IonHeader><IonToolbar><IonTitle>Vista previa</IonTitle><IonButtons slot="end"><IonButton onClick={() => setAmpliada(false)}>Cerrar</IonButton></IonButtons></IonToolbar></IonHeader>
        <IonContent className="ion-padding">{vista && <img src={vista} alt="Vista previa" style={{ width: '100%' }} />}</IonContent>
      </IonModal>

      <EditorPlantilla
        inicial={editar}
        archivosIniciales={archivosEditar}
        almacen={almacen}
        existentes={plantillas.map((t) => t.id)}
        onCerrar={() => { setEditar(null); setArchivosEditar(undefined) }}
        onGuardada={(t) => { setEditar(null); setArchivosEditar(undefined); setMiniaturas((m) => { const { [t.id]: _x, ...resto } = m; void _x; return resto }); setIdSel(t.id); void recargar() }}
      />
      {/* botón flotante para crear desde la integrada */}
      <div className="ion-text-end ion-margin-top">
        <IonButton fill="clear" size="small" onClick={() => duplicar(PLANTILLA_MAFA)}><IonIcon slot="start" icon={addOutline} />Nueva a partir de la integrada</IonButton>
      </div>
    </Pagina>
  )
}
