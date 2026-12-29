import type { ReactNode } from 'react'
import {
  IonPage, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonProgressBar,
  IonRefresher, IonRefresherContent, IonBackButton,
} from '@ionic/react'

interface Props {
  titulo: string
  subtitulo?: string
  acciones?: ReactNode
  cargando?: boolean
  onRefrescar?: () => Promise<unknown> | void
  regresar?: string
  children: ReactNode
}

export default function Pagina({ titulo, subtitulo, acciones, cargando, onRefrescar, regresar, children }: Props) {
  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            {regresar ? <IonBackButton defaultHref={regresar} text="" /> : <IonMenuButton />}
          </IonButtons>
          <IonTitle>
            {titulo}
            {subtitulo && <div className="chico tenue" style={{ fontWeight: 400 }}>{subtitulo}</div>}
          </IonTitle>
          {acciones && <IonButtons slot="end">{acciones}</IonButtons>}
        </IonToolbar>
        {cargando && <IonProgressBar type="indeterminate" />}
      </IonHeader>
      <IonContent className="ion-padding">
        {onRefrescar && (
          <IonRefresher slot="fixed" onIonRefresh={async (e) => { await onRefrescar(); e.detail.complete() }}>
            <IonRefresherContent />
          </IonRefresher>
        )}
        <div className="contenido">{children}</div>
      </IonContent>
    </IonPage>
  )
}
