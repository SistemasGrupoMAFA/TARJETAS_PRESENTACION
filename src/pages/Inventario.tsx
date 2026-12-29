import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  IonButton, IonIcon, IonSearchbar, IonSelect, IonSelectOption, useIonRouter, IonNote,
} from '@ionic/react'
import { addOutline, downloadOutline } from 'ionicons/icons'
import Pagina from '../components/Pagina'
import Estatus from '../components/Estatus'
import FormActivo from '../components/FormActivo'
import { useCargar } from '../hooks/useCargar'
import { listarActivos } from '../repos/activosRepo'
import { listarTipos, listarEmpresas } from '../repos/catalogosRepo'
import { reporteInventario } from '../services/reportes'
import { permisos, useSesion } from '../services/sesion'
import { avisoError } from '../services/ui'
import { ESTATUS_ACTIVO } from '../utils/estatus'
import { contiene } from '../utils/texto'
import { formatoFecha } from '../utils/fechas'

const POR_PAGINA = 100

export default function Inventario() {
  const p = permisos(useSesion())
  const router = useIonRouter()
  const q = new URLSearchParams(useLocation().search)
  const [texto, setTexto] = useState('')
  const [estatus, setEstatus] = useState<string>(q.get('estatus') ?? '')
  const [tipo, setTipo] = useState<number | ''>(q.get('tipo') ? Number(q.get('tipo')) : '')
  const [empresa, setEmpresa] = useState<number | ''>('')
  const [limite, setLimite] = useState(POR_PAGINA)
  const [nuevo, setNuevo] = useState(false)
  const [exportando, setExportando] = useState(false)

  const { datos, cargando, recargar } = useCargar(async () => {
    const [activos, tipos, empresas] = await Promise.all([listarActivos(), listarTipos(), listarEmpresas()])
    return { activos: activos.sort((a, b) => b.id - a.id), tipos, empresas }
  })
  const nombreTipo = (id: number | null) => datos?.tipos.find((t) => t.id === id)?.clave ?? ''
  const nombreEmpresa = (id: number | null) => datos?.empresas.find((e) => e.id === id)?.nombre ?? ''

  const filtrados = useMemo(() => (datos?.activos ?? []).filter((a) =>
    (!estatus || a.estatus === estatus) && (!tipo || a.tipoId === tipo) && (!empresa || a.empresaId === empresa) &&
    (!texto || [a.folio, a.marca, a.modelo, a.numeroSerie, a.imei, a.numeroTelefono, a.iccid, a.personaAsignada?.nombre, a.personaAsignada?.correo, a.macAddress]
      .some((v) => contiene(v, texto)))), [datos, estatus, tipo, empresa, texto])

  async function exportar() {
    setExportando(true)
    try { await reporteInventario(filtrados) } catch (e) { avisoError(e) } finally { setExportando(false) }
  }

  return (
    <Pagina titulo="Activos" subtitulo={datos ? `${filtrados.length} de ${datos.activos.length}` : undefined}
      cargando={cargando || exportando} onRefrescar={recargar}
      acciones={<>
        {p.reportes && <IonButton onClick={exportar} disabled={!filtrados.length || exportando}><IonIcon slot="start" icon={downloadOutline} />Excel</IonButton>}
        {p.editarInventario && <IonButton fill="solid" color="primary" onClick={() => setNuevo(true)}><IonIcon slot="start" icon={addOutline} />Nuevo</IonButton>}
      </>}>
      <div className="fila">
        <IonSearchbar className="crece" value={texto} placeholder="Folio, serie, IMEI, teléfono, persona…"
          onIonInput={(e) => { setTexto(e.detail.value ?? ''); setLimite(POR_PAGINA) }} />
        <IonSelect className="crece" label="Estatus" value={estatus} interface="popover" onIonChange={(e) => setEstatus(e.detail.value)}>
          <IonSelectOption value="">Todos</IonSelectOption>
          {ESTATUS_ACTIVO.map((e) => <IonSelectOption key={e} value={e}>{e}</IonSelectOption>)}
        </IonSelect>
        <IonSelect className="crece" label="Tipo" value={tipo} interface="popover" onIonChange={(e) => setTipo(e.detail.value)}>
          <IonSelectOption value="">Todos</IonSelectOption>
          {datos?.tipos.map((t) => <IonSelectOption key={t.id} value={t.id}>{t.clave}</IonSelectOption>)}
        </IonSelect>
        <IonSelect className="crece" label="Empresa" value={empresa} interface="popover" onIonChange={(e) => setEmpresa(e.detail.value)}>
          <IonSelectOption value="">Todas</IonSelectOption>
          {datos?.empresas.map((x) => <IonSelectOption key={x.id} value={x.id}>{x.nombre}</IonSelectOption>)}
        </IonSelect>
      </div>
      <div className="tabla-contenedor">
        <table className="tabla">
          <thead>
            <tr><th>Folio</th><th>Tipo</th><th>Marca / modelo</th><th>Serie / IMEI</th><th>Estatus</th><th>Asignado a</th><th>Empresa</th><th>Desde</th></tr>
          </thead>
          <tbody>
            {filtrados.slice(0, limite).map((a) => (
              <tr key={a.id} className="clic" onClick={() => router.push(`/activos/${a.id}`)}>
                <td data-etiqueta="Folio" className="mono">{a.folio}</td>
                <td data-etiqueta="Tipo">{nombreTipo(a.tipoId)}</td>
                <td data-etiqueta="Marca / modelo">{a.marca} {a.modelo}</td>
                <td data-etiqueta="Serie / IMEI" className="mono">{a.numeroSerie || a.imei}</td>
                <td data-etiqueta="Estatus"><Estatus valor={a.estatus} /></td>
                <td data-etiqueta="Asignado a">{a.personaAsignada?.nombre ?? ''}</td>
                <td data-etiqueta="Empresa">{nombreEmpresa(a.empresaId)}</td>
                <td data-etiqueta="Desde">{formatoFecha(a.fechaAsignacion)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtrados.length > limite && (
        <div className="ion-text-center ion-margin-top">
          <IonButton fill="outline" onClick={() => setLimite((l) => l + POR_PAGINA)}>Ver más ({filtrados.length - limite})</IonButton>
        </div>
      )}
      {datos && !filtrados.length && <IonNote>No hay activos con esos filtros.</IonNote>}
      {datos && (
        <FormActivo abierto={nuevo} tipos={datos.tipos} empresas={datos.empresas} onCerrar={() => setNuevo(false)}
          onGuardado={(id) => { setNuevo(false); router.push(`/activos/${id}`) }} />
      )}
    </Pagina>
  )
}
