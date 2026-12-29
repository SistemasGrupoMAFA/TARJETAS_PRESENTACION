import { IonBadge } from '@ionic/react'
import { COLOR_ESTATUS, type EstatusActivo } from '../utils/estatus'

export default function Estatus({ valor }: { valor: string }) {
  return <IonBadge color={COLOR_ESTATUS[valor as EstatusActivo] ?? 'medium'}>{valor || '—'}</IonBadge>
}
