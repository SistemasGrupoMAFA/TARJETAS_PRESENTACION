import { useEffect, useState } from 'react'
import { IonSearchbar, IonList, IonItem, IonLabel, IonSpinner, IonNote } from '@ionic/react'
import { buscarEnTenant, type UsuarioTenant } from '../repos/usuariosRepo'
import { avisoError } from '../services/ui'

interface Props { valor?: UsuarioTenant | null; onCambio: (u: UsuarioTenant | null) => void }

/** Busca personas del tenant por nombre o correo. */
export default function SelectorPersona({ valor, onCambio }: Props) {
  const [texto, setTexto] = useState('')
  const [res, setRes] = useState<UsuarioTenant[]>([])
  const [buscando, setBuscando] = useState(false)
  useEffect(() => {
    if (texto.trim().length < 2) { setRes([]); return }
    const t = setTimeout(async () => {
      setBuscando(true)
      try { setRes(await buscarEnTenant(texto)) } catch (e) { avisoError(e) } finally { setBuscando(false) }
    }, 350)
    return () => clearTimeout(t)
  }, [texto])

  if (valor) {
    return (
      <IonItem lines="full">
        <IonLabel>
          <h3>{valor.nombre}</h3>
          <p>{valor.correo}{valor.puesto ? ` · ${valor.puesto}` : ''}</p>
        </IonLabel>
        <IonNote slot="end" color="primary" style={{ cursor: 'pointer' }} onClick={() => onCambio(null)}>Cambiar</IonNote>
      </IonItem>
    )
  }
  return (
    <>
      <IonSearchbar value={texto} placeholder="Buscar por nombre o correo" debounce={0}
        onIonInput={(e) => setTexto(e.detail.value ?? '')} />
      {buscando && <div className="ion-text-center"><IonSpinner name="dots" /></div>}
      <IonList>
        {res.map((u) => (
          <IonItem key={u.correo} button onClick={() => { onCambio(u); setTexto('') }}>
            <IonLabel><h3>{u.nombre}</h3><p>{u.correo}{u.puesto ? ` · ${u.puesto}` : ''}</p></IonLabel>
          </IonItem>
        ))}
      </IonList>
    </>
  )
}
