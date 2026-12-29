import { IonPage, IonContent } from '@ionic/react'
import { iniciarSesion } from '../auth/msal'
import { avisoError } from '../services/ui'

const LogoMicrosoft = () => (
  <svg width="21" height="21" viewBox="0 0 21 21" aria-hidden="true">
    <rect x="1" y="1" width="9" height="9" fill="#f25022" /><rect x="11" y="1" width="9" height="9" fill="#7fba00" />
    <rect x="1" y="11" width="9" height="9" fill="#00a4ef" /><rect x="11" y="11" width="9" height="9" fill="#ffb900" />
  </svg>
)

export default function Login({ error }: { error?: string }) {
  return (
    <IonPage>
      <IonContent>
        <div className="login">
          <div className="marca">GRUPO MAFA</div>
          <h2 style={{ margin: 0 }}>Altas y Activos</h2>
          <p className="tenue">Altas de personal, inventario de equipo y cartas responsivas.</p>
          <button className="boton-ms" onClick={() => iniciarSesion().catch(avisoError)}>
            <LogoMicrosoft /> Iniciar sesión con Microsoft
          </button>
          {error && <p className="error-texto chico">{error}</p>}
        </div>
      </IonContent>
    </IonPage>
  )
}
