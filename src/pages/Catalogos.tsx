import { useEffect, useState, type CSSProperties } from 'react'
import {
  IonSegment, IonSegmentButton, IonLabel, IonButton, IonIcon, IonModal, IonHeader, IonToolbar, IonTitle,
  IonButtons, IonContent, IonList, IonItem, IonInput, IonToggle, IonSelect, IonSelectOption, IonSpinner, IonNote,
  useIonAlert,
} from '@ionic/react'
import { addOutline, cloudDownloadOutline, sparklesOutline } from 'ionicons/icons'
import Pagina from '../components/Pagina'
import { useCargar } from '../hooks/useCargar'
import { listarTipos, listarLicencias } from '../repos/catalogosRepo'
import { COLUMNAS, columnaDe } from '../repos/activosRepo'
import {
  guardarTipo, crearTiposSugeridos, guardarLicencia, licenciasDelTenant, type SkuTenant,
} from '../services/flujoCatalogos'
import { ETIQUETAS } from '../services/flujoInventario'
import { aviso, avisoError, mensajeError } from '../services/ui'
import type { TipoActivo, Licencia, DatosActivo } from '../repos/modelos'

const ESTILO = { '--width': 'min(640px, 100vw)' } as CSSProperties
const CAMPOS_ELEGIBLES = (Object.keys(COLUMNAS) as (keyof DatosActivo)[])
  .filter((k) => !['tipoId', 'estatus', 'empresaId', 'idOrigen', 'comentarios'].includes(k))

type Seccion = 'tipos' | 'licencias'
const TIPO_VACIO: Omit<TipoActivo, 'id'> = { clave: '', nombreCarta: '', prefijoFolio: '', plantillaCarta: 'carta-responsiva.html', camposRequeridos: [], accesoriosDefecto: '', requierePagare: true, tienePin: false, activo: true }
const LIC_VACIA: Omit<Licencia, 'id'> = { skuPartNumber: '', skuId: '', nombreComercial: '', perfilSugerido: '', activo: true }

export default function Catalogos() {
  const [seccion, setSeccion] = useState<Seccion>('tipos')
  const [tipo, setTipo] = useState<{ id?: number; d: Omit<TipoActivo, 'id'> } | null>(null)
  const [lic, setLic] = useState<{ id?: number; d: Omit<Licencia, 'id'> } | null>(null)
  const [skus, setSkus] = useState<SkuTenant[] | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [alerta] = useIonAlert()
  const { datos, cargando, recargar } = useCargar(async () => ({ tipos: await listarTipos(), licencias: await listarLicencias() }))
  useEffect(() => setError(''), [tipo, lic])

  async function guardar(f: () => Promise<void>, cerrar: () => void) {
    setOcupado(true); setError('')
    try { await f(); aviso('Guardado'); cerrar(); await recargar() } catch (e) { setError(mensajeError(e)) } finally { setOcupado(false) }
  }

  function sugeridos() {
    void alerta({
      header: 'Crear tipos sugeridos',
      message: 'Se crearán los tipos acordados que aún no existan (computadora, celular, módem, impresora, tablet, antena satelital, monitor, accesorio, radio, proyector, no break, docking).',
      buttons: ['Cancelar', { text: 'Crear', handler: () => {
        setOcupado(true)
        crearTiposSugeridos().then((n) => { aviso(`${n} tipos creados`); return recargar() }).catch(avisoError).finally(() => setOcupado(false))
      } }],
    })
  }

  async function leerTenant() {
    setOcupado(true)
    try { setSkus(await licenciasDelTenant()) } catch (e) { avisoError(e) } finally { setOcupado(false) }
  }

  return (
    <Pagina titulo="Catálogos" cargando={cargando || ocupado} onRefrescar={recargar}
      acciones={seccion === 'tipos'
        ? <>
            <IonButton onClick={sugeridos}><IonIcon slot="start" icon={sparklesOutline} />Sugeridos</IonButton>
            <IonButton fill="solid" color="primary" onClick={() => setTipo({ d: { ...TIPO_VACIO } })}><IonIcon slot="start" icon={addOutline} />Nuevo</IonButton>
          </>
        : <>
            <IonButton onClick={leerTenant}><IonIcon slot="start" icon={cloudDownloadOutline} />Del tenant</IonButton>
            <IonButton fill="solid" color="primary" onClick={() => setLic({ d: { ...LIC_VACIA } })}><IonIcon slot="start" icon={addOutline} />Nueva</IonButton>
          </>}>
      <IonSegment value={seccion} onIonChange={(e) => setSeccion(e.detail.value as Seccion)} style={{ maxWidth: 420 }}>
        <IonSegmentButton value="tipos"><IonLabel>Tipos de activo</IonLabel></IonSegmentButton>
        <IonSegmentButton value="licencias"><IonLabel>Licencias</IonLabel></IonSegmentButton>
      </IonSegment>
      <p className="chico tenue">Empresas, puestos y segmentos se leen de sus listas existentes y no se editan aquí.</p>

      {seccion === 'tipos' && datos && (
        <div className="tabla-contenedor">
          <table className="tabla">
            <thead><tr><th>Clave</th><th>En carta</th><th>Prefijo</th><th>Obligatorios</th><th>Pagaré</th><th>PIN</th><th>Activo</th></tr></thead>
            <tbody>
              {datos.tipos.map((x) => (
                <tr key={x.id} className="clic" onClick={() => setTipo({ id: x.id, d: { ...x } })}>
                  <td data-etiqueta="Clave"><strong>{x.clave}</strong></td>
                  <td data-etiqueta="En carta">{x.nombreCarta}</td>
                  <td data-etiqueta="Prefijo" className="mono">{x.prefijoFolio}</td>
                  <td data-etiqueta="Obligatorios" className="chico">{x.camposRequeridos.join(', ')}</td>
                  <td data-etiqueta="Pagaré">{x.requierePagare ? 'Sí' : 'No'}</td>
                  <td data-etiqueta="PIN">{x.tienePin ? 'Sí' : 'No'}</td>
                  <td data-etiqueta="Activo">{x.activo ? 'Sí' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!datos.tipos.length && <IonNote>Sin tipos. Usa "Sugeridos" para crear los acordados.</IonNote>}
        </div>
      )}

      {seccion === 'licencias' && datos && (
        <>
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead><tr><th>Nombre</th><th>SKU</th><th>Perfil sugerido</th><th>Activa</th></tr></thead>
              <tbody>
                {datos.licencias.map((x) => (
                  <tr key={x.id} className="clic" onClick={() => setLic({ id: x.id, d: { ...x } })}>
                    <td data-etiqueta="Nombre"><strong>{x.nombreComercial}</strong></td>
                    <td data-etiqueta="SKU" className="mono">{x.skuPartNumber}</td>
                    <td data-etiqueta="Perfil sugerido">{x.perfilSugerido}</td>
                    <td data-etiqueta="Activa">{x.activo ? 'Sí' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {skus && (
            <div className="panel ion-margin-top">
              <h3>Licencias del tenant</h3>
              <table className="tabla">
                <thead><tr><th>SKU</th><th>Compradas</th><th>Usadas</th><th>Disponibles</th><th></th></tr></thead>
                <tbody>
                  {skus.map((s) => {
                    const ya = datos.licencias.some((l) => l.skuId === s.skuId)
                    return (
                      <tr key={s.skuId}>
                        <td data-etiqueta="SKU" className="mono">{s.skuPartNumber}</td>
                        <td data-etiqueta="Compradas">{s.compradas}</td>
                        <td data-etiqueta="Usadas">{s.usadas}</td>
                        <td data-etiqueta="Disponibles"><strong>{s.disponibles}</strong></td>
                        <td>{ya ? <IonNote>En catálogo</IonNote> : (
                          <IonButton size="small" onClick={() => setLic({ d: { ...LIC_VACIA, skuId: s.skuId, skuPartNumber: s.skuPartNumber, nombreComercial: s.skuPartNumber } })}>Agregar</IonButton>)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <IonModal isOpen={!!tipo} onDidDismiss={() => setTipo(null)} style={ESTILO}>
        {tipo && (<>
          <IonHeader><IonToolbar>
            <IonButtons slot="start"><IonButton onClick={() => setTipo(null)}>Cancelar</IonButton></IonButtons>
            <IonTitle>{tipo.id ? tipo.d.clave : 'Nuevo tipo'}</IonTitle>
            <IonButtons slot="end"><IonButton strong disabled={ocupado} onClick={() => guardar(() => guardarTipo(tipo.d, tipo.id), () => setTipo(null))}>
              {ocupado ? <IonSpinner name="dots" /> : 'Guardar'}</IonButton></IonButtons>
          </IonToolbar></IonHeader>
          <IonContent className="ion-padding">
            {error && <p className="error-texto">{error}</p>}
            <IonList>
              {([['clave', 'Clave *'], ['nombreCarta', 'Nombre en la carta *'], ['prefijoFolio', 'Prefijo de folio (máx. 5)'], ['accesoriosDefecto', 'Accesorios por defecto'], ['plantillaCarta', 'Plantilla de carta (archivo en PLANTILLAS)']] as const).map(([k, et]) => (
                <IonItem key={k}><IonInput label={et} labelPlacement="stacked" value={tipo.d[k]} disabled={k === 'clave' && !!tipo.id}
                  onIonInput={(e) => setTipo({ ...tipo, d: { ...tipo.d, [k]: e.detail.value ?? '' } })} /></IonItem>
              ))}
              <IonItem>
                <IonSelect label="Campos obligatorios" labelPlacement="stacked" multiple value={tipo.d.camposRequeridos}
                  onIonChange={(e) => setTipo({ ...tipo, d: { ...tipo.d, camposRequeridos: e.detail.value } })}>
                  {CAMPOS_ELEGIBLES.map((k) => <IonSelectOption key={k} value={columnaDe(k)}>{ETIQUETAS[k]}</IonSelectOption>)}
                </IonSelect>
              </IonItem>
              <IonItem><IonToggle checked={tipo.d.requierePagare} onIonChange={(e) => setTipo({ ...tipo, d: { ...tipo.d, requierePagare: e.detail.checked } })}>Lleva pagaré</IonToggle></IonItem>
              <IonItem><IonToggle checked={tipo.d.tienePin} onIonChange={(e) => setTipo({ ...tipo, d: { ...tipo.d, tienePin: e.detail.checked } })}>Tiene PIN</IonToggle></IonItem>
              <IonItem><IonToggle checked={tipo.d.activo} onIonChange={(e) => setTipo({ ...tipo, d: { ...tipo.d, activo: e.detail.checked } })}>Activo (se ofrece al registrar)</IonToggle></IonItem>
            </IonList>
          </IonContent>
        </>)}
      </IonModal>

      <IonModal isOpen={!!lic} onDidDismiss={() => setLic(null)} style={ESTILO}>
        {lic && (<>
          <IonHeader><IonToolbar>
            <IonButtons slot="start"><IonButton onClick={() => setLic(null)}>Cancelar</IonButton></IonButtons>
            <IonTitle>{lic.id ? lic.d.nombreComercial : 'Nueva licencia'}</IonTitle>
            <IonButtons slot="end"><IonButton strong disabled={ocupado} onClick={() => guardar(() => guardarLicencia(lic.d, lic.id), () => setLic(null))}>
              {ocupado ? <IonSpinner name="dots" /> : 'Guardar'}</IonButton></IonButtons>
          </IonToolbar></IonHeader>
          <IonContent className="ion-padding">
            {error && <p className="error-texto">{error}</p>}
            <IonList>
              {([['nombreComercial', 'Nombre comercial *'], ['skuPartNumber', 'SKU (skuPartNumber) *'], ['skuId', 'SKU_ID (GUID) *']] as const).map(([k, et]) => (
                <IonItem key={k}><IonInput label={et} labelPlacement="stacked" value={lic.d[k]}
                  onIonInput={(e) => setLic({ ...lic, d: { ...lic.d, [k]: e.detail.value ?? '' } })} /></IonItem>
              ))}
              <IonItem>
                <IonSelect label="Se sugiere para" labelPlacement="stacked" value={lic.d.perfilSugerido} interface="popover"
                  onIonChange={(e) => setLic({ ...lic, d: { ...lic.d, perfilSugerido: e.detail.value } })}>
                  <IonSelectOption value="">—</IonSelectOption>
                  <IonSelectOption value="OPER">OPER</IonSelectOption>
                  <IonSelectOption value="ADMIN">ADMIN</IonSelectOption>
                  <IonSelectOption value="AMBOS">AMBOS</IonSelectOption>
                </IonSelect>
              </IonItem>
              <IonItem><IonToggle checked={lic.d.activo} onIonChange={(e) => setLic({ ...lic, d: { ...lic.d, activo: e.detail.checked } })}>Activa</IonToggle></IonItem>
            </IonList>
          </IonContent>
        </>)}
      </IonModal>
    </Pagina>
  )
}
