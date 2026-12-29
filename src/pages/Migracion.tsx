import { useMemo, useState } from 'react'
import {
  IonButton, IonIcon, IonSelect, IonSelectOption, IonProgressBar, IonSegment, IonSegmentButton, IonLabel, IonNote, useIonAlert,
} from '@ionic/react'
import { cloudDownloadOutline, eyeOutline, playOutline, downloadOutline } from 'ionicons/icons'
import Pagina from '../components/Pagina'
import Estatus from '../components/Estatus'
import {
  leer, mapeosSugeridos, guardarMapeos, vistaPrevia, ejecutar, exportarVista,
  type Origen, type Mapeos, type Vista, type Resultado, type Fila,
} from '../services/migracion'
import { ESTATUS_ACTIVO, type EstatusActivo } from '../utils/estatus'
import { aviso, avisoError } from '../services/ui'

type Filtro = 'MIGRAR' | 'ERROR' | 'YA MIGRADO' | 'AVISOS'

export default function Migracion() {
  const [origen, setOrigen] = useState<Origen | null>(null)
  const [mapeos, setMapeos] = useState<Mapeos | null>(null)
  const [vista, setVista] = useState<Vista | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('MIGRAR')
  const [ocupado, setOcupado] = useState(false)
  const [avance, setAvance] = useState<{ hechos: number; total: number } | null>(null)
  const [resultados, setResultados] = useState<Resultado[] | null>(null)
  const [alerta] = useIonAlert()

  async function cargar() {
    setOcupado(true); setVista(null); setResultados(null)
    try {
      const o = await leer()
      setOrigen(o); setMapeos(mapeosSugeridos(o))
      aviso(`${o.catalogo.items.length} activos y ${o.movimientos.items.length} movimientos leídos`, 'info')
    } catch (e) { avisoError(e) } finally { setOcupado(false) }
  }

  function cambiar<K extends keyof Mapeos>(grupo: K, clave: string, valor: Mapeos[K][string]) {
    if (!mapeos) return
    const m = { ...mapeos, [grupo]: { ...mapeos[grupo], [clave]: valor } }
    setMapeos(m); guardarMapeos(m); setVista(null)
  }

  const filas = useMemo(() => (vista?.filas ?? []).filter((f: Fila) =>
    filtro === 'AVISOS' ? f.avisos.length > 0 : f.estado === filtro), [vista, filtro])

  function confirmar() {
    if (!origen || !vista) return
    void alerta({
      header: 'Ejecutar migración',
      message: `Se crearán ${vista.resumen.migrar} activos con su historial y ${vista.resumen.cartas} cartas (copiando los escaneos). Los registros con error no se migran. Puedes volver a ejecutar: lo ya migrado se omite.`,
      buttons: ['Cancelar', { text: 'Migrar', handler: () => {
        setOcupado(true); setAvance({ hechos: 0, total: vista.resumen.migrar })
        ejecutar(origen, vista, (hechos, total) => setAvance({ hechos, total }))
          .then((r) => {
            setResultados(r)
            const mal = r.filter((x) => !x.ok).length
            aviso(mal ? `Migración terminada con ${mal} errores` : `${r.length} activos migrados`, mal ? 'error' : 'ok')
            setVista(vistaPrevia(origen, mapeos!))
          })
          .catch(avisoError).finally(() => { setOcupado(false); setAvance(null) })
      } }],
    })
  }

  const selTipo = (o: Origen, v: string) => (
    <IonSelect value={mapeos!.tipos[v]} interface="popover" placeholder="Elegir" onIonChange={(e) => cambiar('tipos', v, e.detail.value)}>
      {o.tipos.map((t) => <IonSelectOption key={t.id} value={t.id}>{t.clave}</IonSelectOption>)}
    </IonSelect>)
  const selEstatus = (v: string) => (
    <IonSelect value={mapeos!.estatus[v]} interface="popover" placeholder="Elegir" onIonChange={(e) => cambiar('estatus', v, e.detail.value as EstatusActivo)}>
      {ESTATUS_ACTIVO.map((e) => <IonSelectOption key={e} value={e}>{e}</IonSelectOption>)}
    </IonSelect>)
  const selEmpresa = (o: Origen, v: string) => (
    <IonSelect value={mapeos!.empresas[v]} interface="popover" placeholder="Elegir" onIonChange={(e) => cambiar('empresas', v, e.detail.value)}>
      {o.empresas.map((x) => <IonSelectOption key={x.id} value={x.id}>{x.nombre}</IonSelectOption>)}
    </IonSelect>)

  return (
    <Pagina titulo="Migración" subtitulo="CATALOGO_DE_ACTIVOS y MOVIMIENTO_DE_ACTIVOS → inventario nuevo" cargando={ocupado}>
      <div className="panel">
        <h3>1. Leer listas anteriores</h3>
        <p className="tenue chico">Solo lectura: las listas anteriores no se modifican. Los PIN no se migran todavía (se cifran en la fase 3) y el INDICIO no se migra.</p>
        <IonButton onClick={cargar} disabled={ocupado}><IonIcon slot="start" icon={cloudDownloadOutline} />{origen ? 'Volver a leer' : 'Leer'}</IonButton>
        {origen && <p>{origen.catalogo.items.length} activos · {origen.movimientos.items.length} movimientos · {origen.yaMigrados.size} ya migrados</p>}
        {origen?.columnasFaltantes.length ? <p className="error-texto chico">Columnas no encontradas: {origen.columnasFaltantes.join(', ')}</p> : null}
      </div>

      {origen && mapeos && (
        <div className="panel ion-margin-top">
          <h3>2. Homologar valores</h3>
          <p className="tenue chico">Elige a qué valor nuevo corresponde cada valor anterior. Se recuerda en este navegador.</p>
          {!origen.tipos.length && <p className="error-texto">No hay tipos de activo. Créalos en Catálogos → Sugeridos.</p>}
          <div className="rejilla tarjetas">
            {([['Tipo', origen.valores.tipos, (v: string) => selTipo(origen, v)],
              ['Estatus', origen.valores.estatus, selEstatus],
              ['Empresa', origen.valores.empresas, (v: string) => selEmpresa(origen, v)]] as const).map(([titulo, valores, sel]) => (
              <div key={titulo}>
                <h4>{titulo}</h4>
                <table className="tabla homologar">
                  <thead><tr><th>Anterior</th><th>Nuevo</th></tr></thead>
                  <tbody>{valores.map((v) => <tr key={v}><td data-etiqueta="Anterior">{v || '(vacío)'}</td><td data-etiqueta="Nuevo">{sel(v)}</td></tr>)}</tbody>
                </table>
              </div>
            ))}
          </div>
          <IonButton className="ion-margin-top" onClick={() => setVista(vistaPrevia(origen, mapeos))}>
            <IonIcon slot="start" icon={eyeOutline} />Vista previa</IonButton>
        </div>
      )}

      {origen && vista && (
        <div className="panel ion-margin-top">
          <div className="fila entre">
            <h3>3. Vista previa{resultados ? ' y resultados' : ''}</h3>
            <div className="fila">
              <IonButton fill="outline" onClick={() => exportarVista(origen, vista, resultados ?? undefined).catch(avisoError)}>
                <IonIcon slot="start" icon={downloadOutline} />Excel</IonButton>
              <IonButton disabled={ocupado || !vista.resumen.migrar} onClick={confirmar}>
                <IonIcon slot="start" icon={playOutline} />Migrar {vista.resumen.migrar}</IonButton>
            </div>
          </div>
          {avance && <><IonProgressBar value={avance.total ? avance.hechos / avance.total : 0} /><p className="chico">{avance.hechos} de {avance.total}</p></>}
          <div className="rejilla kpis">
            {([['Por migrar', vista.resumen.migrar], ['Con error', vista.resumen.errores], ['Ya migrados', vista.resumen.yaMigrados],
              ['Cartas con escaneo', vista.resumen.cartas], ['Falta responsiva', vista.resumen.faltaResponsiva],
              ['PIN pendientes', vista.resumen.pines], ['Movimientos sin activo', vista.huerfanos.length]] as const).map(([et, n]) => (
              <div key={et} className="kpi"><div className="valor">{n}</div><div className="etiqueta">{et}</div></div>
            ))}
          </div>
          {resultados && resultados.some((r) => !r.ok) && (
            <p className="error-texto chico">{resultados.filter((r) => !r.ok).map((r) => `#${r.origenId}: ${r.error}`).join('\n')}</p>
          )}
          <IonSegment value={filtro} onIonChange={(e) => setFiltro(e.detail.value as Filtro)} className="ion-margin-top" scrollable>
            <IonSegmentButton value="MIGRAR"><IonLabel>Por migrar</IonLabel></IonSegmentButton>
            <IonSegmentButton value="ERROR"><IonLabel>Con error</IonLabel></IonSegmentButton>
            <IonSegmentButton value="AVISOS"><IonLabel>Con avisos</IonLabel></IonSegmentButton>
            <IonSegmentButton value="YA MIGRADO"><IonLabel>Ya migrados</IonLabel></IonSegmentButton>
          </IonSegment>
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead><tr><th>#</th><th>Tipo</th><th>Marca / modelo</th><th>Serie / IMEI</th><th>Estatus final</th><th>Asignado a</th><th>Cartas</th><th>Observaciones</th></tr></thead>
              <tbody>
                {filas.slice(0, 300).map((f) => (
                  <tr key={f.origenId}>
                    <td data-etiqueta="#">{f.origenId}</td>
                    <td data-etiqueta="Tipo">{f.tipo?.clave ?? ''}</td>
                    <td data-etiqueta="Marca / modelo">{f.datos.marca} {f.datos.modelo}</td>
                    <td data-etiqueta="Serie / IMEI" className="mono">{f.datos.numeroSerie || f.datos.imei}</td>
                    <td data-etiqueta="Estatus final"><Estatus valor={f.datos.estatus} /></td>
                    <td data-etiqueta="Asignado a">{f.persona?.nombre ?? ''}</td>
                    <td data-etiqueta="Cartas">{f.cartas.length}{f.faltaResponsiva ? ' · falta' : ''}</td>
                    <td data-etiqueta="Observaciones" className="chico">
                      {f.errores.length > 0 && <div className="error-texto">{f.errores.join('\n')}</div>}
                      {f.avisos.length > 0 && <div className="tenue">{f.avisos.join(' · ')}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filas.length > 300 && <IonNote>Se muestran 300 de {filas.length}. Descarga el Excel para ver todo.</IonNote>}
        </div>
      )}
    </Pagina>
  )
}
