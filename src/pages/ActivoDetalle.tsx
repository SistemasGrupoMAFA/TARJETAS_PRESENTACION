import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { IonButton, IonIcon, IonNote } from '@ionic/react'
import { createOutline, documentAttachOutline } from 'ionicons/icons'
import Pagina from '../components/Pagina'
import Estatus from '../components/Estatus'
import FormActivo from '../components/FormActivo'
import ModalAccion from '../components/ModalAccion'
import { useCargar } from '../hooks/useCargar'
import { leerActivo } from '../repos/activosRepo'
import { movimientosDeActivo } from '../repos/movimientosRepo'
import { cartasDeActivo } from '../repos/cartasRepo'
import { listarTipos, listarEmpresas } from '../repos/catalogosRepo'
import { permisos, useSesion } from '../services/sesion'
import { ETIQUETAS } from '../services/flujoInventario'
import { ACCIONES, TRANSICIONES, type Accion } from '../utils/estatus'
import { formatoFecha } from '../utils/fechas'
import { formatoMoneda } from '../utils/texto'
import type { DatosActivo } from '../repos/modelos'

const MOSTRAR: (keyof DatosActivo)[] = ['marca', 'modelo', 'numeroSerie', 'condicion', 'procesador', 'ram', 'almacenamiento',
  'gpu', 'sistemaOperativo', 'macAddress', 'numeroTelefono', 'companiaTelefonica', 'iccid', 'planTelefonico', 'imei', 'imei2',
  'accesorios', 'precioCompra', 'valorReposicion', 'fechaCompra', 'factura', 'idOrigen', 'comentarios']

export default function ActivoDetalle() {
  const id = Number(useParams().id)
  const p = permisos(useSesion())
  const [editar, setEditar] = useState(false)
  const [accion, setAccion] = useState<Accion | null>(null)
  const { datos, cargando, recargar } = useCargar(async () => {
    const [activo, movimientos, cartas, tipos, empresas] = await Promise.all([
      leerActivo(id), movimientosDeActivo(id), cartasDeActivo(id), listarTipos(), listarEmpresas(),
    ])
    return { activo, movimientos, cartas, tipos, empresas }
  }, [id])

  const a = datos?.activo
  const valor = (k: keyof DatosActivo) => {
    const v = a?.[k]
    if (k === 'precioCompra' || k === 'valorReposicion') return formatoMoneda(v as number | null)
    if (k === 'fechaCompra') return formatoFecha(v as string | null)
    return v == null ? '' : String(v)
  }

  return (
    <Pagina titulo={a?.folio ?? 'Activo'} subtitulo={a ? `${a.marca} ${a.modelo}` : undefined} regresar="/inventario"
      cargando={cargando} onRefrescar={recargar}
      acciones={p.editarInventario && a && a.estatus !== 'BAJA' && (
        <IonButton onClick={() => setEditar(true)}><IonIcon slot="start" icon={createOutline} />Editar</IonButton>)}>
      {a && datos && (
        <div className="rejilla dos">
          <div className="panel">
            <div className="fila entre">
              <h3>{datos.tipos.find((t) => t.id === a.tipoId)?.clave}</h3>
              <Estatus valor={a.estatus} />
            </div>
            <dl className="datos">
              <dt>Empresa</dt><dd>{datos.empresas.find((e) => e.id === a.empresaId)?.nombre}</dd>
              <dt>Asignado a</dt><dd>{a.personaAsignada ? <>{a.personaAsignada.nombre}<br /><span className="tenue chico">{a.personaAsignada.correo}</span></> : '—'}</dd>
              {a.fechaAsignacion && <><dt>Desde</dt><dd>{formatoFecha(a.fechaAsignacion)}</dd></>}
              {MOSTRAR.filter((k) => valor(k)).map((k) => <div key={k} style={{ display: 'contents' }}><dt>{ETIQUETAS[k]}</dt><dd>{valor(k)}</dd></div>)}
              <dt>PIN</dt><dd>{a.tienePin ? 'Registrado (cifrado)' : 'Sin registrar'}</dd>
            </dl>
            {p.editarInventario && (
              <div className="fila ion-margin-top">
                {TRANSICIONES[a.estatus].map((x) => (
                  <IonButton key={x} size="small" fill={ACCIONES[x].peligrosa ? 'outline' : 'solid'} color={ACCIONES[x].peligrosa ? 'danger' : 'primary'}
                    disabled={x === 'baja' && !p.darDeBajaActivo} onClick={() => setAccion(x)}>
                    {ACCIONES[x].etiqueta}
                  </IonButton>
                ))}
              </div>
            )}
          </div>
          <div>
            <div className="panel">
              <h3>Cartas responsivas</h3>
              {!datos.cartas.length && <IonNote>Sin cartas registradas.</IonNote>}
              {datos.cartas.map((c) => (
                <div key={c.id} className="fila entre" style={{ padding: '6px 0' }}>
                  <div>
                    <strong className="mono">{c.folio}</strong> · {c.nombreRecibe}
                    <div className="chico tenue">{c.estatus} · {formatoFecha(c.fechaEntrega)}{c.migrada ? ' · migrada' : ''}</div>
                  </div>
                  {c.escaneoFirmado && (
                    <IonButton size="small" fill="clear" href={c.escaneoFirmado} target="_blank">
                      <IonIcon slot="start" icon={documentAttachOutline} />Escaneo
                    </IonButton>
                  )}
                </div>
              ))}
            </div>
            <div className="panel ion-margin-top">
              <h3>Historial</h3>
              <div className="tabla-contenedor">
                <table className="tabla">
                  <thead><tr><th>Fecha</th><th>Movimiento</th><th>Persona</th></tr></thead>
                  <tbody>
                    {datos.movimientos.map((m) => (
                      <tr key={m.id}>
                        <td data-etiqueta="Fecha" style={{ whiteSpace: 'nowrap' }}>{formatoFecha(m.fecha)}<div className="chico tenue">{m.folio}</div></td>
                        <td data-etiqueta="Movimiento">
                          <strong>{m.tipo}</strong>
                          <div className="chico">{m.estatusAnterior && `${m.estatusAnterior} → `}{m.estatusNuevo}{m.condicion && ` · ${m.condicion}`}</div>
                          {m.comentarios && <div className="chico tenue">{m.comentarios}</div>}
                          {m.realizo && <div className="chico tenue">Registró: {m.realizo.nombre}</div>}
                        </td>
                        <td data-etiqueta="Persona">{m.persona?.nombre ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
      {a && datos && (
        <>
          <FormActivo abierto={editar} activo={a} tipos={datos.tipos} empresas={datos.empresas}
            onCerrar={() => setEditar(false)} onGuardado={() => { setEditar(false); void recargar() }} />
          <ModalAccion activo={a} accion={accion} onCerrar={() => setAccion(null)} onHecho={() => { setAccion(null); void recargar() }} />
        </>
      )}
    </Pagina>
  )
}
