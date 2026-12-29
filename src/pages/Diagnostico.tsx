import { useState } from 'react'
import { IonButton, IonIcon, IonBadge, IonCheckbox, useIonAlert } from '@ionic/react'
import { buildOutline, refreshOutline } from 'ionicons/icons'
import Pagina from '../components/Pagina'
import { useCargar } from '../hooks/useCargar'
import { revisar, configurar, PASOS, type Paso, type Estado } from '../services/diagnostico'
import { aviso, avisoError } from '../services/ui'

const COLOR: Record<Estado, string> = { ok: 'success', pendiente: 'warning', cambio: 'tertiary', error: 'danger', na: 'medium' }
const TEXTO: Record<Estado, string> = { ok: 'OK', pendiente: 'Pendiente', cambio: 'Cambiado', error: 'Error', na: '—' }

export default function Diagnostico() {
  const { datos, cargando, recargar } = useCargar(revisar)
  const [pasos, setPasos] = useState<Paso[]>(PASOS.map((p) => p.clave))
  const [progreso, setProgreso] = useState('')
  const [errores, setErrores] = useState<string[] | null>(null)
  const [alerta] = useIonAlert()

  const pendientes = datos?.filter((d) => !d.externa && Object.values(d.pasos).some((x) => x && x.estado !== 'ok')).length ?? 0
  const faltaExterna = datos?.some((d) => d.externa && !d.existe)

  function ejecutar() {
    void alerta({
      header: 'Configurar sitio',
      message: `Se aplicarán: ${PASOS.filter((p) => pasos.includes(p.clave)).map((p) => p.titulo).join(', ')}. `
        + 'Se pedirán permisos elevados de SharePoint. No se modifican las listas existentes de empresas, puestos ni proyectos. '
        + (pasos.includes('permisos') ? 'Al aplicar permisos, solo propietarios del sitio y los grupos de la app tendrán acceso a estas listas.' : ''),
      buttons: ['Cancelar', { text: 'Configurar', handler: () => {
        setProgreso('Iniciando…'); setErrores(null)
        configurar(pasos, setProgreso)
          .then((e) => { setErrores(e); aviso(e.length ? `Terminó con ${e.length} avisos` : 'Sitio configurado', e.length ? 'error' : 'ok'); return recargar() })
          .catch(avisoError).finally(() => setProgreso(''))
      } }],
    })
  }

  return (
    <Pagina titulo="Diagnóstico" subtitulo="Listas, columnas, vistas y permisos de SharePoint" cargando={cargando || !!progreso} onRefrescar={recargar}
      acciones={<>
        <IonButton onClick={() => void recargar()} disabled={!!progreso}><IonIcon slot="start" icon={refreshOutline} />Revisar</IonButton>
        <IonButton fill="solid" color="primary" disabled={!pasos.length || !!progreso || faltaExterna} onClick={ejecutar}>
          <IonIcon slot="start" icon={buildOutline} />Configurar sitio</IonButton>
      </>}>
      <div className="panel">
        <div className="fila" style={{ gap: 18 }}>
          {PASOS.map((p) => (
            <IonCheckbox key={p.clave} labelPlacement="end" checked={pasos.includes(p.clave)}
              onIonChange={(e) => setPasos(e.detail.checked ? [...pasos, p.clave] : pasos.filter((x) => x !== p.clave))}>
              <strong>{p.titulo}</strong> <span className="chico tenue">{p.descripcion}</span>
            </IonCheckbox>
          ))}
        </div>
        <p className="chico tenue" style={{ marginBottom: 0 }}>
          Configurar es seguro de repetir: solo cambia lo que no coincide. Para los permisos debes ser propietario del sitio.
          {datos && ` ${pendientes} listas con pendientes.`}
        </p>
      </div>
      {progreso && <p><strong>{progreso}</strong></p>}
      {faltaExterna && <p className="error-texto">Falta una lista existente (empresas, puestos o proyectos). Revisa "externas" en config.js.</p>}
      {errores && (
        <div className="panel ion-margin-top">
          <h3>{errores.length ? 'Avisos de la última configuración' : 'Última configuración sin avisos'}</h3>
          {errores.length > 0 && <p className="error-texto chico">{errores.join('\n')}</p>}
        </div>
      )}
      {datos && (
        <div className="tabla-contenedor ion-margin-top">
          <table className="tabla">
            <thead><tr><th>Lista</th>{PASOS.map((p) => <th key={p.clave}>{p.titulo}</th>)}<th>Detalle</th></tr></thead>
            <tbody>
              {datos.map((d) => (
                <tr key={d.nombre}>
                  <td data-etiqueta="Lista"><strong>{d.nombre}</strong>{d.externa && <div className="chico tenue">existente, solo lectura</div>}</td>
                  {PASOS.map((p) => {
                    const x = d.pasos[p.clave]
                    return <td key={p.clave} data-etiqueta={p.titulo}>{x ? <IonBadge color={COLOR[x.estado]}>{TEXTO[x.estado]}</IonBadge> : <span className="tenue">—</span>}</td>
                  })}
                  <td data-etiqueta="Detalle" className="chico">
                    {Object.entries(d.pasos).filter(([, x]) => x && x.detalle.length).map(([k, x]) => (
                      <div key={k}><span className="tenue">{PASOS.find((p) => p.clave === k)?.titulo}:</span> {x!.detalle.join(', ')}</div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Pagina>
  )
}
