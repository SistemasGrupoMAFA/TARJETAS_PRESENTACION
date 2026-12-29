import { IonApp, IonRouterOutlet, IonSplitPane, IonSpinner } from '@ionic/react'
import { IonReactRouter } from '@ionic/react-router'
import { Route, Routes, Navigate } from 'react-router-dom'
import Menu from './components/Menu'
import Avisos from './components/Avisos'
import Protegida from './components/Protegida'
import Login from './pages/Login'
import SinAcceso from './pages/SinAcceso'
import Inicio from './pages/Inicio'
import Inventario from './pages/Inventario'
import ActivoDetalle from './pages/ActivoDetalle'
import Catalogos from './pages/Catalogos'
import Reportes from './pages/Reportes'
import Migracion from './pages/Migracion'
import Diagnostico from './pages/Diagnostico'
import Perfiles from './pages/Perfiles'
import Firmas from './pages/Firmas'
import { useSesion, permisos } from './services/sesion'

export default function App() {
  const s = useSesion()
  const p = permisos(s)

  if (s.estado === 'cargando') {
    return <IonApp><div className="login"><IonSpinner /></div></IonApp>
  }
  if (s.estado === 'sinSesion' || s.estado === 'error') {
    return <IonApp><Avisos /><Login error={s.error} /></IonApp>
  }
  if (!p.algunRol) {
    return <IonApp><SinAcceso /></IonApp>
  }
  return (
    <IonApp>
      <Avisos />
      <IonReactRouter>
        <IonSplitPane contentId="principal" when="lg">
          <Menu />
          <IonRouterOutlet id="principal">
            <Routes>
              <Route path="/" element={<Inicio />} />
              <Route path="/inventario" element={<Protegida si={p.verInventario}><Inventario /></Protegida>} />
              <Route path="/activos/:id" element={<Protegida si={p.verInventario}><ActivoDetalle /></Protegida>} />
              <Route path="/catalogos" element={<Protegida si={p.catalogos}><Catalogos /></Protegida>} />
              <Route path="/reportes" element={<Protegida si={p.reportes}><Reportes /></Protegida>} />
              <Route path="/migracion" element={<Protegida si={p.migracion}><Migracion /></Protegida>} />
              <Route path="/firmas" element={<Protegida si={p.firmas}><Firmas /></Protegida>} />
              <Route path="/configuracion" element={<Protegida si={p.perfiles}><Perfiles /></Protegida>} />
              <Route path="/diagnostico" element={<Protegida si={p.diagnostico}><Diagnostico /></Protegida>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </IonRouterOutlet>
        </IonSplitPane>
      </IonReactRouter>
    </IonApp>
  )
}
