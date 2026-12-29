import { useEffect } from 'react'
import { useIonToast } from '@ionic/react'
import { checkmarkCircleOutline, alertCircleOutline, informationCircleOutline } from 'ionicons/icons'
import { escucharAvisos } from '../services/ui'

export default function Avisos() {
  const [mostrar] = useIonToast()
  useEffect(() => escucharAvisos((a) => {
    void mostrar({
      message: a.texto,
      duration: a.tipo === 'error' ? 6000 : 3000,
      color: a.tipo === 'error' ? 'danger' : a.tipo === 'ok' ? 'success' : 'medium',
      icon: a.tipo === 'error' ? alertCircleOutline : a.tipo === 'ok' ? checkmarkCircleOutline : informationCircleOutline,
      position: 'bottom',
      buttons: [{ text: 'Cerrar', role: 'cancel' }],
    })
  }), [mostrar])
  return null
}
