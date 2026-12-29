import { IonPage, IonContent, IonButton } from '@ionic/react'
import { cerrarSesion } from '../auth/msal'
import { useSesion } from '../services/sesion'

export default function SinAcceso() {
  const s = useSesion()
  return (
    <IonPage>
      <IonContent>
        <div className="login">
          <h2>Sin acceso</h2>
          <p className="tenue">
            {s.usuario?.correo} no tiene un perfil en esta aplicación.<br />
            Pide a un administrador que te asigne un perfil.
            Después cierra sesión y vuelve a entrar.
          </p>
          <IonButton fill="outline" onClick={() => void cerrarSesion()}>Cerrar sesión</IonButton>
        </div>
      </IonContent>
    </IonPage>
  )
}
