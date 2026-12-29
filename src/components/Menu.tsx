import {
  IonMenu, IonHeader, IonToolbar, IonTitle, IonContent, IonList, IonItem, IonIcon, IonLabel, IonMenuToggle,
  IonListHeader, IonFooter, IonSegment, IonSegmentButton, IonNote,
} from '@ionic/react'
import { useLocation } from 'react-router-dom'
import {
  homeOutline, laptopOutline, pricetagsOutline, documentTextOutline, swapHorizontalOutline, constructOutline,
  logOutOutline, sunnyOutline, moonOutline, contrastOutline, peopleOutline, mailOutline,
} from 'ionicons/icons'
import config from '../config'
import { useSesion, permisos } from '../services/sesion'
import { cerrarSesion } from '../auth/msal'
import { useTema, type Tema } from '../hooks/useTema'

interface Opcion { ruta: string; titulo: string; icono: string; si: boolean }

export default function Menu() {
  const s = useSesion()
  const p = permisos(s)
  const { pathname } = useLocation()
  const { tema, setTema } = useTema()
  const grupos: { titulo: string; opciones: Opcion[] }[] = [
    { titulo: '', opciones: [{ ruta: '/', titulo: 'Inicio', icono: homeOutline, si: p.algunRol }] },
    {
      titulo: 'Inventario', opciones: [
        { ruta: '/inventario', titulo: 'Activos', icono: laptopOutline, si: p.verInventario },
        { ruta: '/reportes', titulo: 'Reportes', icono: documentTextOutline, si: p.reportes },
        { ruta: '/catalogos', titulo: 'Catálogos', icono: pricetagsOutline, si: p.catalogos },
      ],
    },
    {
      titulo: 'Herramientas', opciones: [
        { ruta: '/firmas', titulo: 'Firmas de correo', icono: mailOutline, si: p.firmas },
      ],
    },
    {
      titulo: 'Administración', opciones: [
        { ruta: '/configuracion', titulo: 'Perfiles', icono: peopleOutline, si: p.perfiles },
        { ruta: '/migracion', titulo: 'Migración', icono: swapHorizontalOutline, si: p.migracion },
        { ruta: '/diagnostico', titulo: 'Diagnóstico', icono: constructOutline, si: p.diagnostico },
      ],
    },
  ]
  const roles = Object.entries(s.roles).filter(([, v]) => v).map(([k]) => (
    { administrador: 'Administrador', capitalHumano: 'Capital Humano' } as Record<string, string>)[k])

  return (
    <IonMenu contentId="principal" type="overlay">
      <IonHeader>
        <IonToolbar color="primary">
          <IonTitle>{config.app?.nombre ?? 'Altas y Activos'}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {grupos.map((g) => {
          const visibles = g.opciones.filter((o) => o.si)
          if (!visibles.length) return null
          return (
            <IonList key={g.titulo || 'inicio'} lines="none">
              {g.titulo && <IonListHeader>{g.titulo}</IonListHeader>}
              {visibles.map((o) => (
                <IonMenuToggle key={o.ruta} autoHide={false}>
                  <IonItem routerLink={o.ruta} routerDirection="root" detail={false}
                    color={(o.ruta === '/' ? pathname === '/' : pathname.startsWith(o.ruta)) ? 'light' : undefined}>
                    <IonIcon slot="start" icon={o.icono} />
                    <IonLabel>{o.titulo}</IonLabel>
                  </IonItem>
                </IonMenuToggle>
              ))}
            </IonList>
          )
        })}
      </IonContent>
      <IonFooter className="ion-padding">
        {s.usuario && (
          <div className="chico">
            <strong>{s.usuario.nombre}</strong>
            <div className="tenue">{s.usuario.correo}</div>
            <IonNote>{roles.join(' · ') || 'Sin perfil'}</IonNote>
          </div>
        )}
        <IonSegment value={tema} onIonChange={(e) => setTema(e.detail.value as Tema)} style={{ margin: '10px 0' }}>
          <IonSegmentButton value="claro" aria-label="Claro"><IonIcon icon={sunnyOutline} /></IonSegmentButton>
          <IonSegmentButton value="sistema" aria-label="Sistema"><IonIcon icon={contrastOutline} /></IonSegmentButton>
          <IonSegmentButton value="oscuro" aria-label="Oscuro"><IonIcon icon={moonOutline} /></IonSegmentButton>
        </IonSegment>
        <IonItem button lines="none" onClick={() => void cerrarSesion()}>
          <IonIcon slot="start" icon={logOutOutline} />
          <IonLabel>Cerrar sesión</IonLabel>
        </IonItem>
        <div className="chico tenue">v{config.app?.version ?? ''}</div>
      </IonFooter>
    </IonMenu>
  )
}
