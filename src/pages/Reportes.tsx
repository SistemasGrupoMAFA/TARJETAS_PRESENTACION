import { useState } from 'react'
import { IonButton, IonIcon, IonInput, IonItem } from '@ionic/react'
import { downloadOutline } from 'ionicons/icons'
import Pagina from '../components/Pagina'
import { reporteInventario, reporteResumen, reporteAsignaciones, reporteMovimientos } from '../services/reportes'
import { avisoError, aviso } from '../services/ui'
import { hoyIso } from '../utils/fechas'

export default function Reportes() {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const hoy = hoyIso()
  const [desde, setDesde] = useState(`${hoy.slice(0, 8)}01`)
  const [hasta, setHasta] = useState(hoy)

  const correr = (clave: string, f: () => Promise<void>) => async () => {
    setOcupado(clave)
    try { await f(); aviso('Reporte descargado') } catch (e) { avisoError(e) } finally { setOcupado(null) }
  }
  const Boton = ({ clave, f }: { clave: string; f: () => Promise<void> }) => (
    <IonButton disabled={!!ocupado} onClick={correr(clave, f)}>
      <IonIcon slot="start" icon={downloadOutline} />{ocupado === clave ? 'Generando…' : 'Descargar Excel'}
    </IonButton>
  )

  return (
    <Pagina titulo="Reportes" cargando={!!ocupado}>
      <div className="rejilla tarjetas">
        <div className="panel">
          <h3>Inventario completo</h3>
          <p className="tenue">Todos los activos con especificaciones, telefonía, compra y persona asignada.</p>
          <Boton clave="inv" f={() => reporteInventario()} />
        </div>
        <div className="panel">
          <h3>Resumen</h3>
          <p className="tenue">Conteo por tipo y por empresa contra estatus, con totales.</p>
          <Boton clave="res" f={reporteResumen} />
        </div>
        <div className="panel">
          <h3>Asignaciones por persona</h3>
          <p className="tenue">Equipo que tiene cada persona, con valor de reposición.</p>
          <Boton clave="asi" f={reporteAsignaciones} />
        </div>
        <div className="panel">
          <h3>Movimientos</h3>
          <p className="tenue">Altas, asignaciones, devoluciones, reparaciones y bajas en un periodo.</p>
          <div className="fila">
            <IonItem className="crece"><IonInput label="Desde" labelPlacement="stacked" type="date" value={desde} max={hasta} onIonInput={(e) => setDesde(e.detail.value || desde)} /></IonItem>
            <IonItem className="crece"><IonInput label="Hasta" labelPlacement="stacked" type="date" value={hasta} min={desde} max={hoy} onIonInput={(e) => setHasta(e.detail.value || hasta)} /></IonItem>
          </div>
          <Boton clave="mov" f={() => reporteMovimientos(desde, hasta)} />
        </div>
      </div>
    </Pagina>
  )
}
