import { useEffect, useState } from 'react'
import {
  IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonList, IonItem,
  IonSelect, IonSelectOption, IonTextarea, IonInput, IonListHeader, IonSpinner,
} from '@ionic/react'
import SelectorPersona from './SelectorPersona'
import type { Activo } from '../repos/modelos'
import type { UsuarioTenant } from '../repos/usuariosRepo'
import { ACCIONES, CONDICIONES, estatusDestino, type Accion, type Condicion } from '../utils/estatus'
import { ejecutarAccion } from '../services/flujoInventario'
import { hoyIso } from '../utils/fechas'
import { aviso, mensajeError } from '../services/ui'

interface Props { activo: Activo; accion: Accion | null; onCerrar: () => void; onHecho: (a: Activo) => void }

export default function ModalAccion({ activo, accion, onCerrar, onHecho }: Props) {
  const [persona, setPersona] = useState<UsuarioTenant | null>(null)
  const [condicion, setCondicion] = useState<Condicion | ''>('')
  const [motivo, setMotivo] = useState('')
  const [fecha, setFecha] = useState(hoyIso())
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!accion) return
    setPersona(null); setCondicion(activo.condicion || ''); setMotivo(''); setFecha(hoyIso()); setError('')
  }, [accion, activo])

  if (!accion) return null
  const def = ACCIONES[accion]
  const destino = estatusDestino(accion, !!activo.personaAsignada)

  async function confirmar() {
    setEnviando(true); setError('')
    try {
      const a = await ejecutarAccion(activo.id, accion!, { correoPersona: persona?.correo, condicion, motivo, fecha })
      aviso(`${activo.folio}: ${def.etiqueta.toLowerCase()} registrado`)
      onHecho(a)
    } catch (e) {
      setError(mensajeError(e))
    } finally { setEnviando(false) }
  }

  return (
    <IonModal isOpen onDidDismiss={onCerrar}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onCerrar}>Cancelar</IonButton></IonButtons>
          <IonTitle>{def.etiqueta}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong color={def.peligrosa ? 'danger' : 'primary'} disabled={enviando || (def.pidePersona && !persona)} onClick={confirmar}>
              {enviando ? <IonSpinner name="dots" /> : 'Confirmar'}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <p><strong>{activo.folio}</strong> · {activo.marca} {activo.modelo}<br />
          <span className="tenue">{activo.estatus} → {destino}</span></p>
        {activo.personaAsignada && !def.pidePersona && <p className="chico">Asignado a: {activo.personaAsignada.nombre}</p>}
        {error && <p className="error-texto">{error}</p>}
        <IonList>
          {def.pidePersona && (<><IonListHeader>Persona que recibe</IonListHeader><SelectorPersona valor={persona} onCambio={setPersona} /></>)}
          {def.pideCondicion && (
            <IonItem>
              <IonSelect label="Condición del equipo" labelPlacement="stacked" value={condicion} interface="popover"
                onIonChange={(e) => setCondicion(e.detail.value)}>
                {CONDICIONES.map((c) => <IonSelectOption key={c} value={c}>{c}</IonSelectOption>)}
              </IonSelect>
            </IonItem>
          )}
          <IonItem>
            <IonInput label="Fecha" labelPlacement="stacked" type="date" value={fecha} max={hoyIso()}
              onIonInput={(e) => setFecha(e.detail.value || hoyIso())} />
          </IonItem>
          <IonItem>
            <IonTextarea label={def.pideMotivo ? 'Motivo *' : 'Comentarios'} labelPlacement="stacked" autoGrow value={motivo}
              onIonInput={(e) => setMotivo(e.detail.value ?? '')} />
          </IonItem>
        </IonList>
        {accion === 'asignar' && (
          <p className="chico tenue">La carta responsiva se genera desde la app en la fase 2. Mientras tanto, la asignación queda registrada en el historial.</p>
        )}
      </IonContent>
    </IonModal>
  )
}
