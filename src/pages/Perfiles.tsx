import { useState, type CSSProperties } from 'react'
import {
  IonButton, IonIcon, IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonContent, IonList, IonItem,
  IonCheckbox, IonLabel, IonListHeader, IonSpinner, IonBadge, IonNote, useIonAlert, useIonRouter,
} from '@ionic/react'
import { personAddOutline, trashOutline, createOutline } from 'ionicons/icons'
import Pagina from '../components/Pagina'
import SelectorPersona from '../components/SelectorPersona'
import { useCargar } from '../hooks/useCargar'
import { useSesion } from '../services/sesion'
import { leerPerfiles, guardarPerfil, quitarPerfil, PERFILES, etiquetaPerfil, type Perfil } from '../services/flujoPerfiles'
import { aviso, avisoError, mensajeError } from '../services/ui'
import type { UsuarioTenant } from '../repos/usuariosRepo'

export default function Perfiles() {
  const s = useSesion()
  const router = useIonRouter()
  const [alerta] = useIonAlert()
  const [edicion, setEdicion] = useState<{ nuevo: boolean; persona: UsuarioTenant | null; perfiles: string[] } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const { datos, cargando, recargar, error: errorCarga } = useCargar(leerPerfiles)

  const abrir = (p?: Perfil) => {
    setError('')
    setEdicion(p
      ? { nuevo: false, persona: { nombre: p.nombre, correo: p.correo, puesto: '' }, perfiles: [...p.perfiles] }
      : { nuevo: true, persona: null, perfiles: [] })
  }

  async function guardar() {
    if (!edicion?.persona) return
    setGuardando(true); setError('')
    try {
      const avisos = await guardarPerfil({ correo: edicion.persona.correo, nombre: edicion.persona.nombre, perfiles: edicion.perfiles })
      aviso(avisos.length ? `Perfil guardado. Revisa: ${avisos.join(' · ')}` : 'Perfil guardado', avisos.length ? 'error' : 'ok')
      setEdicion(null); await recargar()
    } catch (e) { setError(mensajeError(e)) } finally { setGuardando(false) }
  }

  function quitar(p: Perfil) {
    void alerta({
      header: 'Quitar perfiles',
      message: `${p.nombre} dejará de tener los perfiles del panel. Si también tiene un rol en Entra ID, lo conserva.`,
      buttons: ['Cancelar', { text: 'Quitar', role: 'destructive', handler: () => {
        quitarPerfil(p.correo).then((avisos) => {
          aviso(avisos.length ? `Perfil quitado. Revisa: ${avisos.join(' · ')}` : 'Perfil quitado', avisos.length ? 'error' : 'ok')
          return recargar()
        }).catch(avisoError)
      } }],
    })
  }

  const cambiar = (v: string, si: boolean) => edicion && setEdicion({
    ...edicion, perfiles: si ? [...new Set([...edicion.perfiles, v])] : edicion.perfiles.filter((x) => x !== v),
  })

  return (
    <Pagina titulo="Perfiles" subtitulo="Quién puede usar la aplicación" cargando={cargando} onRefrescar={recargar}
      acciones={<IonButton fill="solid" color="primary" onClick={() => abrir()} disabled={!!errorCarga}>
        <IonIcon slot="start" icon={personAddOutline} />Agregar</IonButton>}>
      <div className="panel">
        <p style={{ marginTop: 0 }}>
          Los perfiles de esta pantalla <strong>se suman</strong> a los roles asignados en Entra ID
          (<em>Aplicaciones empresariales → Usuarios y grupos</em>). Quien tiene el rol Administrador en Entra ID siempre es Administrador.
          Los cambios aplican la próxima vez que la persona inicie sesión. También se agregan o quitan de los grupos de SharePoint
          que dan acceso a las listas.
        </p>
        <div className="fila">
          {PERFILES.map((p) => <div key={p.valor} className="chico"><IonBadge color={p.valor === PERFILES[0].valor ? 'primary' : 'tertiary'}>{p.etiqueta}</IonBadge> {p.descripcion}</div>)}
        </div>
        {s.origen && (
          <p className="chico tenue">
            Tu acceso: {s.origen.entra.administrador ? 'Administrador por Entra ID' : s.origen.panel.administrador ? 'Administrador por este panel' : ''}
            {s.roles.capitalHumano ? ' · Capital Humano' : ''}
          </p>
        )}
      </div>

      {errorCarga && (
        <div className="panel ion-margin-top">
          <p className="error-texto">No se pudo leer la lista CONFIG_ALTAS. Si aún no existe, créala desde Diagnóstico.</p>
          <IonButton fill="outline" onClick={() => router.push('/diagnostico')}>Ir a Diagnóstico</IonButton>
        </div>
      )}

      {datos && (
        <div className="tabla-contenedor ion-margin-top">
          <table className="tabla">
            <thead><tr><th>Persona</th><th>Perfiles</th><th></th></tr></thead>
            <tbody>
              {datos.map((p) => (
                <tr key={p.correo}>
                  <td data-etiqueta="Persona"><strong>{p.nombre}</strong><div className="chico tenue">{p.correo}</div></td>
                  <td data-etiqueta="Perfiles"><div className="fila">{p.perfiles.map((x) => <IonBadge key={x} color={x === PERFILES[0].valor ? 'primary' : 'tertiary'}>{etiquetaPerfil(x)}</IonBadge>)}</div></td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    <IonButton fill="clear" size="small" onClick={() => abrir(p)} aria-label="Editar"><IonIcon icon={createOutline} /></IonButton>
                    <IonButton fill="clear" size="small" color="danger" onClick={() => quitar(p)} aria-label="Quitar"><IonIcon icon={trashOutline} /></IonButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!datos.length && <IonNote>Nadie tiene perfiles en el panel. El acceso viene solo de los roles de Entra ID.</IonNote>}
        </div>
      )}

      <IonModal isOpen={!!edicion} onDidDismiss={() => setEdicion(null)} style={{ '--width': 'min(560px, 100vw)' } as CSSProperties}>
        {edicion && (<>
          <IonHeader><IonToolbar>
            <IonButtons slot="start"><IonButton onClick={() => setEdicion(null)}>Cancelar</IonButton></IonButtons>
            <IonTitle>{edicion.nuevo ? 'Agregar persona' : 'Editar perfiles'}</IonTitle>
            <IonButtons slot="end">
              <IonButton strong disabled={guardando || !edicion.persona || !edicion.perfiles.length} onClick={guardar}>
                {guardando ? <IonSpinner name="dots" /> : 'Guardar'}</IonButton>
            </IonButtons>
          </IonToolbar></IonHeader>
          <IonContent className="ion-padding">
            {error && <p className="error-texto">{error}</p>}
            <IonList>
              <IonListHeader>Persona</IonListHeader>
              {edicion.nuevo
                ? <SelectorPersona valor={edicion.persona} onCambio={(persona) => {
                    const existente = datos?.find((d) => d.correo === persona?.correo)
                    setEdicion({ ...edicion, persona, perfiles: existente ? [...existente.perfiles] : edicion.perfiles })
                  }} />
                : <IonItem lines="full"><IonLabel><h3>{edicion.persona?.nombre}</h3><p>{edicion.persona?.correo}</p></IonLabel></IonItem>}
              <IonListHeader>Perfiles</IonListHeader>
              {PERFILES.map((p) => (
                <IonItem key={p.valor}>
                  <IonCheckbox checked={edicion.perfiles.includes(p.valor)} onIonChange={(e) => cambiar(p.valor, e.detail.checked)} justify="start" labelPlacement="end">
                    <strong>{p.etiqueta}</strong><div className="chico tenue" style={{ whiteSpace: 'normal' }}>{p.descripcion}</div>
                  </IonCheckbox>
                </IonItem>
              ))}
            </IonList>
          </IonContent>
        </>)}
      </IonModal>
    </Pagina>
  )
}
