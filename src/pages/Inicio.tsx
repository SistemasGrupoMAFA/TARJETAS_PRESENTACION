import { useIonRouter } from '@ionic/react'
import Pagina from '../components/Pagina'
import { useSesion, permisos } from '../services/sesion'
import { useCargar } from '../hooks/useCargar'
import { listarActivos } from '../repos/activosRepo'
import { listarTipos } from '../repos/catalogosRepo'
import { ESTATUS_ACTIVO } from '../utils/estatus'
import type { Activo, TipoActivo } from '../repos/modelos'

export default function Inicio() {
  const s = useSesion()
  const p = permisos(s)
  const router = useIonRouter()
  const { datos, cargando, recargar } = useCargar<{ activos: Activo[]; tipos: TipoActivo[] } | null>(
    async () => (p.verInventario ? { activos: await listarActivos(), tipos: await listarTipos() } : null), [p.verInventario])

  return (
    <Pagina titulo="Inicio" subtitulo={s.usuario?.nombre} cargando={cargando} onRefrescar={recargar}>
      {!p.verInventario && (
        <div className="panel">
          <h3>Bienvenido</h3>
          <p>El registro de altas y bajas de personal estará disponible en la siguiente fase.</p>
        </div>
      )}
      {datos && (
        <>
          <h3>Inventario</h3>
          <div className="rejilla kpis">
            <div className="kpi" onClick={() => router.push('/inventario')}>
              <div className="valor">{datos.activos.length}</div><div className="etiqueta">Total</div>
            </div>
            {ESTATUS_ACTIVO.map((e) => (
              <div key={e} className="kpi" onClick={() => router.push(`/inventario?estatus=${encodeURIComponent(e)}`)}>
                <div className="valor">{datos.activos.filter((a) => a.estatus === e).length}</div>
                <div className="etiqueta">{e}</div>
              </div>
            ))}
          </div>
          <h3 style={{ marginTop: 28 }}>Por tipo</h3>
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead><tr><th>Tipo</th><th>Disponibles</th><th>Asignados</th><th>En reparación</th><th>Total</th></tr></thead>
              <tbody>
                {datos.tipos.map((t) => {
                  const de = datos.activos.filter((a) => a.tipoId === t.id)
                  if (!de.length) return null
                  return (
                    <tr key={t.id} className="clic" onClick={() => router.push(`/inventario?tipo=${t.id}`)}>
                      <td data-etiqueta="Tipo">{t.clave}</td>
                      <td data-etiqueta="Disponibles">{de.filter((a) => a.estatus === 'DISPONIBLE').length}</td>
                      <td data-etiqueta="Asignados">{de.filter((a) => a.estatus === 'ASIGNADO').length}</td>
                      <td data-etiqueta="En reparación">{de.filter((a) => a.estatus === 'EN REPARACION').length}</td>
                      <td data-etiqueta="Total"><strong>{de.length}</strong></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Pagina>
  )
}
