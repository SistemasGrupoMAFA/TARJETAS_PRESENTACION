import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonList, IonListHeader,
  IonItem, IonInput, IonSelect, IonSelectOption, IonTextarea, IonSpinner,
} from '@ionic/react'
import type { Activo, DatosActivo, TipoActivo, Ref } from '../repos/modelos'
import { ACTIVO_VACIO, ETIQUETAS, crearNuevoActivo, editarActivo } from '../services/flujoInventario'
import { columnaDe } from '../repos/activosRepo'
import { CONDICIONES, COMPANIAS } from '../utils/estatus'
import { fechaAInput } from '../utils/fechas'
import { aviso, mensajeError } from '../services/ui'

interface Props {
  abierto: boolean
  activo?: Activo
  tipos: TipoActivo[]
  empresas: Ref[]
  onCerrar: () => void
  onGuardado: (id: number) => void
}

type K = keyof DatosActivo
const GRUPOS: { titulo: string; campos: K[]; telefonia?: boolean }[] = [
  { titulo: 'General', campos: ['marca', 'modelo', 'numeroSerie', 'condicion', 'accesorios'] },
  { titulo: 'Especificaciones', campos: ['procesador', 'ram', 'almacenamiento', 'gpu', 'sistemaOperativo', 'macAddress'] },
  { titulo: 'Telefonía y SIM', campos: ['numeroTelefono', 'companiaTelefonica', 'iccid', 'planTelefonico', 'imei', 'imei2'], telefonia: true },
  { titulo: 'Compra', campos: ['precioCompra', 'valorReposicion', 'fechaCompra', 'factura'] },
]
const NUMERICOS: K[] = ['precioCompra', 'valorReposicion']

export default function FormActivo({ abierto, activo, tipos, empresas, onCerrar, onGuardado }: Props) {
  const [d, setD] = useState<DatosActivo>(ACTIVO_VACIO)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const contenido = useRef<HTMLIonContentElement>(null)

  useEffect(() => {
    if (!abierto) return
    setError('')
    setD(activo ? { ...activo, fechaCompra: fechaAInput(activo.fechaCompra) || null } : { ...ACTIVO_VACIO })
  }, [abierto, activo])

  const tipo = tipos.find((t) => t.id === d.tipoId)
  const requeridos = useMemo(() => new Set<string>(['marca', 'modelo', ...(tipo?.camposRequeridos ?? []).map((c) => c.toUpperCase())]), [tipo])
  const esReq = (k: K) => requeridos.has(k) || requeridos.has(columnaDe(k))
  const mostrarTelefonia = !tipo || tipo.tienePin || /CELULAR|MODEM|TABLET|ANTENA/.test(tipo.clave) ||
    GRUPOS[2].campos.some((k) => esReq(k) || d[k])

  const poner = <T extends K>(k: T, v: DatosActivo[T]) => setD((x) => ({ ...x, [k]: v }))

  const elegirTipo = (id: number) => {
    const t = tipos.find((x) => x.id === id)
    setD((x) => ({ ...x, tipoId: id, accesorios: x.accesorios || t?.accesoriosDefecto || '' }))
  }

  async function guardar() {
    setGuardando(true); setError('')
    try {
      const id = activo ? (await editarActivo(activo, d, tipo), activo.id) : await crearNuevoActivo(d, tipo)
      aviso(activo ? 'Activo actualizado' : 'Activo registrado')
      onGuardado(id)
    } catch (e) {
      setError(mensajeError(e))
      void contenido.current?.scrollToTop(300)
    } finally {
      setGuardando(false)
    }
  }

  const campo = (k: K) => {
    const etiqueta = `${ETIQUETAS[k]}${esReq(k) ? ' *' : ''}`
    if (k === 'condicion') {
      return (
        <IonItem key={k}>
          <IonSelect label={etiqueta} labelPlacement="stacked" value={d.condicion} interface="popover"
            onIonChange={(e) => poner('condicion', e.detail.value)}>
            {CONDICIONES.map((c) => <IonSelectOption key={c} value={c}>{c}</IonSelectOption>)}
          </IonSelect>
        </IonItem>
      )
    }
    if (k === 'companiaTelefonica') {
      return (
        <IonItem key={k}>
          <IonSelect label={etiqueta} labelPlacement="stacked" value={d.companiaTelefonica} interface="popover"
            onIonChange={(e) => poner('companiaTelefonica', e.detail.value)}>
            <IonSelectOption value="">—</IonSelectOption>
            {COMPANIAS.map((c) => <IonSelectOption key={c} value={c}>{c}</IonSelectOption>)}
          </IonSelect>
        </IonItem>
      )
    }
    if (k === 'fechaCompra') {
      return (
        <IonItem key={k}>
          <IonInput label={etiqueta} labelPlacement="stacked" type="date" value={d.fechaCompra ?? ''}
            onIonInput={(e) => poner('fechaCompra', e.detail.value || null)} />
        </IonItem>
      )
    }
    const numerico = NUMERICOS.includes(k)
    return (
      <IonItem key={k}>
        <IonInput label={etiqueta} labelPlacement="stacked" type={numerico ? 'number' : 'text'}
          inputmode={numerico ? 'decimal' : ['imei', 'imei2', 'iccid', 'numeroTelefono'].includes(k) ? 'numeric' : undefined}
          value={(d[k] as string | number | null) ?? ''}
          onIonInput={(e) => {
            const v = e.detail.value ?? ''
            poner(k, (numerico ? (v === '' ? null : Number(v)) : v) as DatosActivo[typeof k])
          }} />
      </IonItem>
    )
  }

  return (
    <IonModal isOpen={abierto} onDidDismiss={onCerrar} style={{ '--width': 'min(760px, 100vw)', '--height': 'min(92vh, 900px)' } as CSSProperties}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onCerrar}>Cancelar</IonButton></IonButtons>
          <IonTitle>{activo ? `Editar ${activo.folio}` : 'Nuevo activo'}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={guardando} onClick={guardar}>{guardando ? <IonSpinner name="dots" /> : 'Guardar'}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding" ref={contenido}>
        {error && <p className="error-texto">{error}</p>}
        <IonList>
          <IonItem>
            <IonSelect label="Tipo *" labelPlacement="stacked" value={d.tipoId} interface="popover"
              disabled={!!activo} onIonChange={(e) => elegirTipo(Number(e.detail.value))}>
              {tipos.filter((t) => t.activo || t.id === d.tipoId).map((t) => <IonSelectOption key={t.id} value={t.id}>{t.clave}</IonSelectOption>)}
            </IonSelect>
          </IonItem>
          <IonItem>
            <IonSelect label="Empresa *" labelPlacement="stacked" value={d.empresaId} interface="popover"
              onIonChange={(e) => poner('empresaId', Number(e.detail.value))}>
              {empresas.map((e) => <IonSelectOption key={e.id} value={e.id}>{e.nombre}</IonSelectOption>)}
            </IonSelect>
          </IonItem>
          {GRUPOS.filter((g) => !g.telefonia || mostrarTelefonia).map((g) => (
            <div key={g.titulo}>
              <IonListHeader>{g.titulo}</IonListHeader>
              {g.campos.map(campo)}
            </div>
          ))}
          <IonListHeader>Notas</IonListHeader>
          <IonItem>
            <IonTextarea label="Comentarios" labelPlacement="stacked" autoGrow value={d.comentarios}
              onIonInput={(e) => poner('comentarios', e.detail.value ?? '')} />
          </IonItem>
        </IonList>
        {!activo && <p className="chico tenue">El activo se registra como DISPONIBLE. Para entregarlo usa "Asignar" en su detalle.</p>}
        {tipo?.tienePin && <p className="chico tenue">El PIN se captura cifrado cuando esté activo el servicio de aprovisionamiento (fase 3).</p>}
      </IonContent>
    </IonModal>
  )
}
