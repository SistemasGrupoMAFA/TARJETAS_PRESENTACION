// Versión local de Firmas de correo: un solo HTML, sin inicio de sesión ni SharePoint.
// Fondo MAFA y fuentes van embebidos; las plantillas personalizadas se guardan en este navegador.
import { createRoot } from 'react-dom/client'
import { IonApp, setupIonicReact } from '@ionic/react'

import '@ionic/react/css/core.css'
import '@ionic/react/css/normalize.css'
import '@ionic/react/css/structure.css'
import '@ionic/react/css/typography.css'
import '@ionic/react/css/padding.css'
import '@ionic/react/css/flex-utils.css'
import '@ionic/react/css/display.css'
import '@ionic/react/css/palettes/dark.class.css'
import '../../theme/variables.css'
import '../../theme/global.css'

import fondoMafa from '../../../public/firmas/mafa/fondo.png?inline'
import dDin from '../../../public/fuentes/D-DIN.woff2?inline'
import dDinBold from '../../../public/fuentes/D-DIN-Bold.woff2?inline'
import dDinCond from '../../../public/fuentes/D-DINCondensed.woff2?inline'
import dDinCondBold from '../../../public/fuentes/D-DINCondensed-Bold.woff2?inline'
import roboto from '../../../public/fuentes/RobotoCondensed-400.woff2?inline'
import robotoBold from '../../../public/fuentes/RobotoCondensed-700.woff2?inline'

import Avisos from '../../components/Avisos'
import FirmasPantalla from '../FirmasPantalla'
import { almacenLocal } from '../almacenLocal'
import { usarRecursos } from '../modelo'
import { aplicarTema } from '../../hooks/useTema'

usarRecursos({
  fondoMafa,
  fuentes: {
    'D-DIN': dDin, 'D-DIN Bold': dDinBold, 'D-DIN Condensed': dDinCond, 'D-DIN Condensed Bold': dDinCondBold,
    'Roboto Condensed': roboto, 'Roboto Condensed Bold': robotoBold,
  },
})

setupIonicReact({ mode: 'md' })
aplicarTema()
createRoot(document.getElementById('root')!).render(
  <IonApp>
    <Avisos />
    <FirmasPantalla almacen={almacenLocal} subtitulo="Versión local · Grupo MAFA" />
  </IonApp>,
)
