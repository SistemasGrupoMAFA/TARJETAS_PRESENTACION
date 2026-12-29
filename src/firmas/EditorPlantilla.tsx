// Editor de plantillas de firma: fondo, fuentes y elementos de texto (se mueven arrastrándolos).
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as PE } from 'react'
import {
  IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonList, IonItem, IonInput,
  IonSelect, IonSelectOption, IonToggle, IonListHeader, IonSpinner, IonIcon, IonSegment, IonSegmentButton, IonLabel,
} from '@ionic/react'
import { addOutline, trashOutline, imageOutline, textOutline } from 'ionicons/icons'
import {
  CAMPOS, FUENTES_INTEGRADAS, DATOS_EJEMPLO, nuevoId,
  type Plantilla, type Elemento, type ElementoTexto, type ElementoFila, type Datos, type Campo,
} from './modelo'
import { dibujar, prepararFuentes, cargarImagen, type Caja } from './render'
import type { Almacen, ArchivosPlantilla } from './almacen'
import { aviso, mensajeError } from '../services/ui'
import { sinEspeciales } from '../utils/texto'

interface Props {
  inicial: Plantilla | null
  /** Archivos que ya trae la plantilla (p. ej. al importar) */
  archivosIniciales?: ArchivosPlantilla
  almacen: Almacen
  existentes: string[]
  onCerrar: () => void
  onGuardada: (p: Plantilla) => void
}

const ESTILO = { '--width': '100vw', '--height': '100vh' } as CSSProperties
const clon = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

export default function EditorPlantilla({ inicial, archivosIniciales, almacen, existentes, onCerrar, onGuardada }: Props) {
  const [pl, setP] = useState<Plantilla | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const [datos, setDatos] = useState<Datos>(DATOS_EJEMPLO)
  const [archivos, setArchivos] = useState<ArchivosPlantilla>({ fuentes: [] })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [panel, setPanel] = useState<'elementos' | 'plantilla' | 'ejemplo'>('elementos')
  const canvas = useRef<HTMLCanvasElement>(null)
  const cajas = useRef<Caja[]>([])
  const arrastre = useRef<{ id: string; x: number; y: number; ex: number; ey: number } | null>(null)

  useEffect(() => {
    if (!inicial) { setP(null); return }
    const c = clon(inicial)
    c.fondoUrl = inicial.fondoUrl
    c.fuentes = inicial.fuentes.map((f) => ({ ...f }))
    setP(c); setSel(c.elementos[0]?.id ?? null); setArchivos(archivosIniciales ?? { fuentes: [] }); setError(''); setPanel('elementos')
  }, [inicial, archivosIniciales])

  // Redibujo
  useEffect(() => {
    if (!pl || !canvas.current) return
    const p = pl
    let vigente = true
    ;(async () => {
      await prepararFuentes(p)
      const img = await cargarImagen(p.fondoUrl ?? p.fondo)
      if (!vigente || !canvas.current) return
      const c = canvas.current
      c.width = p.ancho; c.height = p.alto
      const ctx = c.getContext('2d')!
      const r = dibujar(ctx, p, img, datos)
      cajas.current = r.cajas
      const caja = r.cajas.find((x) => x.id === sel)
      const e = p.elementos.find((x) => x.id === sel)
      if (e) {
        ctx.save()
        ctx.strokeStyle = '#00b3ff'; ctx.lineWidth = Math.max(2, p.ancho / 600); ctx.setLineDash([12, 8])
        if (caja) ctx.strokeRect(caja.x - 6, caja.y - 6, caja.w + 12, caja.h + 12)
        ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(5, p.ancho / 400), 0, Math.PI * 2); ctx.fillStyle = '#00b3ff'; ctx.fill()
        if (e.anchoMax > 0) {
          const x0 = e.alinear === 'center' ? e.x - e.anchoMax / 2 : e.alinear === 'right' ? e.x - e.anchoMax : e.x
          ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(0,179,255,.6)'; ctx.strokeRect(x0, e.y + 8, e.anchoMax, 1)
        }
        ctx.restore()
      }
    })().catch((e) => setError(mensajeError(e)))
    return () => { vigente = false }
  }, [pl, datos, sel])

  if (!inicial || !pl) return null
  const p: Plantilla = pl
  const elemento = p.elementos.find((e) => e.id === sel)

  const cambiarP = (c: Partial<Plantilla>) => setP({ ...p, ...c })
  const cambiarE = (id: string, c: Partial<ElementoTexto> | Partial<ElementoFila>) =>
    setP({ ...p, elementos: p.elementos.map((e) => (e.id === id ? ({ ...e, ...c } as Elemento) : e)) })

  // ───────── Arrastre ─────────
  const aPlantilla = (ev: PE<HTMLCanvasElement>) => {
    const r = ev.currentTarget.getBoundingClientRect()
    return { x: (ev.clientX - r.left) * (p.ancho / r.width), y: (ev.clientY - r.top) * (p.alto / r.height) }
  }
  function abajo(ev: PE<HTMLCanvasElement>) {
    const pt = aPlantilla(ev)
    const golpe = [...cajas.current].reverse().find((c) => pt.x >= c.x - 10 && pt.x <= c.x + c.w + 10 && pt.y >= c.y - 10 && pt.y <= c.y + c.h + 10)
    const id = golpe?.id ?? sel
    if (!id) return
    const e = p.elementos.find((x) => x.id === id)!
    setSel(id)
    arrastre.current = { id, x: pt.x, y: pt.y, ex: e.x, ey: e.y }
    ev.currentTarget.setPointerCapture(ev.pointerId)
  }
  function mover(ev: PE<HTMLCanvasElement>) {
    const a = arrastre.current
    if (!a) return
    const pt = aPlantilla(ev)
    cambiarE(a.id, { x: Math.round(a.ex + pt.x - a.x), y: Math.round(a.ey + pt.y - a.y) })
  }
  const arriba = () => { arrastre.current = null }

  // ───────── Archivos ─────────
  async function nuevoFondo(f: File) {
    const url = URL.createObjectURL(f)
    const img = await cargarImagen(url)
    const factor = img.naturalWidth / p.ancho
    const ext = (f.name.split('.').pop() ?? 'png').toLowerCase()
    // Mantiene la composición: escala posiciones y tamaños al nuevo ancho.
    const escalar = (e: Elemento): Elemento => {
      const base = { ...e, x: Math.round(e.x * factor), y: Math.round(e.y * (img.naturalHeight / p.alto)), tamano: Math.round(e.tamano * factor), anchoMax: Math.round(e.anchoMax * factor) }
      return e.tipo === 'fila' ? { ...base, separador: { ...e.separador, alto: Math.round(e.separador.alto * factor), espacio: Math.round(e.separador.espacio * factor), grosor: Math.max(1, Math.round(e.separador.grosor * factor)) } } as ElementoFila : base as ElementoTexto
    }
    setP({ ...p, fondo: `fondo.${ext}`, fondoUrl: url, ancho: img.naturalWidth, alto: img.naturalHeight, salidaAncho: Math.min(p.salidaAncho, img.naturalWidth), elementos: p.elementos.map(escalar) })
    setArchivos((a) => ({ ...a, fondo: f }))
  }
  function nuevaFuente(f: File) {
    const nombre = f.name.replace(/\.(ttf|otf|woff2?)$/i, '')
    const archivo = sinEspeciales(f.name, { mayusculas: false }).replace(/\s/g, '_')
    setP({ ...p, fuentes: [...p.fuentes.filter((x) => x.nombre !== nombre), { nombre, archivo, url: URL.createObjectURL(f) }] })
    setArchivos((a) => ({ ...a, fuentes: [...a.fuentes.filter((x) => x.archivo !== archivo), { archivo, blob: f }] }))
    aviso(`Fuente "${nombre}" agregada. Elígela en los elementos.`, 'info')
  }

  function agregar(tipo: 'texto' | 'fila') {
    const base = { id: nuevoId(), x: Math.round(p.ancho / 2), y: Math.round(p.alto / 2), alinear: 'center' as const, fuente: 'Roboto Condensed', tamano: Math.round(p.ancho / 45), color: '#ffffff', transformar: 'ninguno' as const, anchoMax: Math.round(p.ancho * 0.4) }
    const e: Elemento = tipo === 'texto'
      ? { ...base, tipo, etiqueta: 'Correo', campo: 'correo', prefijo: '' }
      : { ...base, tipo, etiqueta: 'Fila', formatoTelefono: true, partes: [{ campo: 'telefonoDirecto', prefijo: 'D ' }, { campo: 'telefonoMovil', prefijo: 'M ' }], separador: { tipo: 'linea', texto: '|', color: '#ffffff', grosor: 2, alto: base.tamano, espacio: Math.round(base.tamano * 0.8) } }
    setP({ ...p, elementos: [...p.elementos, e] }); setSel(e.id)
  }

  async function guardar() {
    setGuardando(true); setError('')
    try {
      if (!p.nombre.trim()) throw new Error('Ponle nombre a la plantilla')
      let id = p.id
      if (p.origen === 'integrada' || !id) {
        const base = sinEspeciales(p.nombre, { mayusculas: false }).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plantilla'
        id = existentes.includes(base) ? `${base}-${nuevoId().slice(0, 4)}` : base
      }
      const final: Plantilla = { ...p, id }
      await almacen.guardar(final, archivos)
      aviso(`Plantilla guardada en ${almacen.etiqueta.split(' (')[0]}`)
      onGuardada(final)
    } catch (e) { setError(mensajeError(e)) } finally { setGuardando(false) }
  }

  const fuentes = [...FUENTES_INTEGRADAS.map((f) => f.nombre), ...p.fuentes.map((f) => f.nombre)]
  const num = (v: string | null | undefined, d = 0) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v))
  const campoSel = (valor: Campo, cambiar: (c: Campo) => void, etiqueta = 'Campo') => (
    <IonSelect label={etiqueta} labelPlacement="stacked" value={valor} interface="popover" onIonChange={(ev) => cambiar(ev.detail.value)}>
      {CAMPOS.map((c) => <IonSelectOption key={c.clave} value={c.clave}>{c.etiqueta}</IonSelectOption>)}
    </IonSelect>
  )

  return (
    <IonModal isOpen onDidDismiss={onCerrar} style={ESTILO}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onCerrar}>Cancelar</IonButton></IonButtons>
          <IonTitle>{p.origen === 'integrada' ? `Copia de ${p.nombre}` : p.nombre || 'Nueva plantilla'}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={guardando} onClick={guardar}>{guardando ? <IonSpinner name="dots" /> : 'Guardar'}</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {error && <p className="error-texto">{error}</p>}
        <div className="editor-firma">
          <div>
            <canvas ref={canvas} className="lienzo-firma" onPointerDown={abajo} onPointerMove={mover} onPointerUp={arriba} onPointerCancel={arriba} />
            <p className="chico tenue">Arrastra un texto para moverlo. El punto azul es su ancla (alineación y línea base); la línea punteada, su ancho máximo. {p.ancho}×{p.alto} px · salida {p.salidaAncho} px de ancho.</p>
          </div>
          <div className="panel-editor">
            <IonSegment value={panel} onIonChange={(e) => setPanel(e.detail.value as typeof panel)}>
              <IonSegmentButton value="elementos"><IonLabel>Textos</IonLabel></IonSegmentButton>
              <IonSegmentButton value="plantilla"><IonLabel>Plantilla</IonLabel></IonSegmentButton>
              <IonSegmentButton value="ejemplo"><IonLabel>Ejemplo</IonLabel></IonSegmentButton>
            </IonSegment>

            {panel === 'plantilla' && (
              <IonList>
                <IonItem><IonInput label="Nombre *" labelPlacement="stacked" value={p.nombre} onIonInput={(e) => cambiarP({ nombre: e.detail.value ?? '' })} /></IonItem>
                <IonItem><IonInput label="Descripción" labelPlacement="stacked" value={p.descripcion} onIonInput={(e) => cambiarP({ descripcion: e.detail.value ?? '' })} /></IonItem>
                <IonItem><IonInput label="Ancho del PNG final (px)" labelPlacement="stacked" type="number" value={p.salidaAncho}
                  onIonInput={(e) => cambiarP({ salidaAncho: Math.min(p.ancho, Math.max(200, num(e.detail.value, p.salidaAncho))) })} /></IonItem>
                <IonListHeader>Imagen de fondo</IonListHeader>
                <p className="chico tenue">PNG o JPG con el diseño sin textos variables. Recomendado: el doble del ancho final (p. ej. 2400 px para 1200).</p>
                <label className="boton-archivo"><IonIcon icon={imageOutline} /> Cambiar imagen
                  <input type="file" accept="image/png,image/jpeg" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void nuevoFondo(f); e.target.value = '' }} />
                </label>
                <IonListHeader>Fuentes propias</IonListHeader>
                <p className="chico tenue">Sube .ttf, .otf, .woff o .woff2 si tienes la licencia (por ejemplo, DIN Alternate y Dax Condensed originales).</p>
                {p.fuentes.map((f) => (
                  <IonItem key={f.nombre} lines="none">
                    <IonLabel>{f.nombre}<p>{f.archivo}</p></IonLabel>
                    <IonButton fill="clear" color="danger" slot="end" onClick={() => cambiarP({ fuentes: p.fuentes.filter((x) => x.nombre !== f.nombre) })}><IonIcon icon={trashOutline} /></IonButton>
                  </IonItem>
                ))}
                <label className="boton-archivo"><IonIcon icon={textOutline} /> Subir fuente
                  <input type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) nuevaFuente(f); e.target.value = '' }} />
                </label>
              </IonList>
            )}

            {panel === 'ejemplo' && (
              <IonList>
                <p className="chico tenue">Datos para la vista previa del editor.</p>
                {CAMPOS.map((c) => (
                  <IonItem key={c.clave}><IonInput label={c.etiqueta} labelPlacement="stacked" value={datos[c.clave]} onIonInput={(e) => setDatos({ ...datos, [c.clave]: e.detail.value ?? '' })} /></IonItem>
                ))}
              </IonList>
            )}

            {panel === 'elementos' && (
              <>
                <div className="fila" style={{ margin: '8px 0' }}>
                  {p.elementos.map((e) => (
                    <IonButton key={e.id} size="small" fill={e.id === sel ? 'solid' : 'outline'} onClick={() => setSel(e.id)}>{e.etiqueta}</IonButton>
                  ))}
                  <IonButton size="small" fill="clear" onClick={() => agregar('texto')}><IonIcon slot="start" icon={addOutline} />Texto</IonButton>
                  <IonButton size="small" fill="clear" onClick={() => agregar('fila')}><IonIcon slot="start" icon={addOutline} />Fila</IonButton>
                </div>
                {elemento && (
                  <IonList>
                    <IonItem><IonInput label="Etiqueta" labelPlacement="stacked" value={elemento.etiqueta} onIonInput={(e) => cambiarE(elemento.id, { etiqueta: e.detail.value ?? '' })} /></IonItem>
                    {elemento.tipo === 'texto' ? (
                      <>
                        <IonItem>{campoSel(elemento.campo, (c) => cambiarE(elemento.id, { campo: c }))}</IonItem>
                        <IonItem><IonInput label="Prefijo (p. ej. «D »)" labelPlacement="stacked" value={elemento.prefijo} onIonInput={(e) => cambiarE(elemento.id, { prefijo: e.detail.value ?? '' })} /></IonItem>
                      </>
                    ) : (
                      <>
                        {elemento.partes.map((pt, i) => (
                          <div key={i} className="fila">
                            <IonItem className="crece">{campoSel(pt.campo, (c) => cambiarE(elemento.id, { partes: elemento.partes.map((x, j) => (j === i ? { ...x, campo: c } : x)) }), `Parte ${i + 1}`)}</IonItem>
                            <IonItem style={{ width: 110 }}><IonInput label="Prefijo" labelPlacement="stacked" value={pt.prefijo} onIonInput={(e) => cambiarE(elemento.id, { partes: elemento.partes.map((x, j) => (j === i ? { ...x, prefijo: e.detail.value ?? '' } : x)) })} /></IonItem>
                            <IonButton fill="clear" color="danger" disabled={elemento.partes.length < 2} onClick={() => cambiarE(elemento.id, { partes: elemento.partes.filter((_, j) => j !== i) })}><IonIcon icon={trashOutline} /></IonButton>
                          </div>
                        ))}
                        {elemento.partes.length < 4 && <IonButton size="small" fill="clear" onClick={() => cambiarE(elemento.id, { partes: [...elemento.partes, { campo: 'correo', prefijo: '' }] })}><IonIcon slot="start" icon={addOutline} />Parte</IonButton>}
                        <IonItem>
                          <IonSelect label="Separador" labelPlacement="stacked" value={elemento.separador.tipo} interface="popover"
                            onIonChange={(e) => cambiarE(elemento.id, { separador: { ...elemento.separador, tipo: e.detail.value } })}>
                            <IonSelectOption value="linea">Línea</IonSelectOption><IonSelectOption value="texto">Texto</IonSelectOption><IonSelectOption value="ninguno">Ninguno (solo espacio)</IonSelectOption>
                          </IonSelect>
                        </IonItem>
                        <div className="rejilla dos" style={{ gap: 0 }}>
                          {elemento.separador.tipo === 'texto' && <IonItem><IonInput label="Texto" labelPlacement="stacked" value={elemento.separador.texto} onIonInput={(e) => cambiarE(elemento.id, { separador: { ...elemento.separador, texto: e.detail.value ?? '' } })} /></IonItem>}
                          {elemento.separador.tipo !== 'ninguno' && <IonItem><IonInput label="Color" labelPlacement="stacked" type="text" value={elemento.separador.color} onIonInput={(e) => cambiarE(elemento.id, { separador: { ...elemento.separador, color: e.detail.value ?? '#ffffff' } })} /><input type="color" value={elemento.separador.color} onChange={(e) => cambiarE(elemento.id, { separador: { ...elemento.separador, color: e.target.value } })} /></IonItem>}
                          <IonItem><IonInput label="Espacio a cada lado" labelPlacement="stacked" type="number" value={elemento.separador.espacio} onIonInput={(e) => cambiarE(elemento.id, { separador: { ...elemento.separador, espacio: num(e.detail.value) } })} /></IonItem>
                          {elemento.separador.tipo === 'linea' && <>
                            <IonItem><IonInput label="Grosor" labelPlacement="stacked" type="number" value={elemento.separador.grosor} onIonInput={(e) => cambiarE(elemento.id, { separador: { ...elemento.separador, grosor: num(e.detail.value, 1) } })} /></IonItem>
                            <IonItem><IonInput label="Alto" labelPlacement="stacked" type="number" value={elemento.separador.alto} onIonInput={(e) => cambiarE(elemento.id, { separador: { ...elemento.separador, alto: num(e.detail.value, 10) } })} /></IonItem>
                          </>}
                        </div>
                      </>
                    )}
                    <div className="rejilla dos" style={{ gap: 0 }}>
                      <IonItem><IonInput label="X" labelPlacement="stacked" type="number" value={elemento.x} onIonInput={(e) => cambiarE(elemento.id, { x: num(e.detail.value) })} /></IonItem>
                      <IonItem><IonInput label="Y (línea base)" labelPlacement="stacked" type="number" value={elemento.y} onIonInput={(e) => cambiarE(elemento.id, { y: num(e.detail.value) })} /></IonItem>
                      <IonItem><IonInput label="Tamaño (px)" labelPlacement="stacked" type="number" value={elemento.tamano} onIonInput={(e) => cambiarE(elemento.id, { tamano: Math.max(4, num(e.detail.value, 10)) })} /></IonItem>
                      <IonItem><IonInput label="Ancho máximo (0 = libre)" labelPlacement="stacked" type="number" value={elemento.anchoMax} onIonInput={(e) => cambiarE(elemento.id, { anchoMax: Math.max(0, num(e.detail.value)) })} /></IonItem>
                      <IonItem><IonInput label="Espacio entre letras" labelPlacement="stacked" type="number" value={elemento.espaciado ?? 0} onIonInput={(e) => cambiarE(elemento.id, { espaciado: num(e.detail.value) })} /></IonItem>
                      <IonItem><IonInput label="Color" labelPlacement="stacked" value={elemento.color} onIonInput={(e) => cambiarE(elemento.id, { color: e.detail.value ?? '#ffffff' })} /><input type="color" value={elemento.color} onChange={(e) => cambiarE(elemento.id, { color: e.target.value })} /></IonItem>
                    </div>
                    <IonItem>
                      <IonSelect label="Fuente" labelPlacement="stacked" value={elemento.fuente} interface="popover" onIonChange={(e) => cambiarE(elemento.id, { fuente: e.detail.value })}>
                        {fuentes.map((f) => <IonSelectOption key={f} value={f}>{f}</IonSelectOption>)}
                      </IonSelect>
                    </IonItem>
                    <IonItem>
                      <IonSelect label="Alineación" labelPlacement="stacked" value={elemento.alinear} interface="popover" onIonChange={(e) => cambiarE(elemento.id, { alinear: e.detail.value })}>
                        <IonSelectOption value="left">Izquierda</IonSelectOption><IonSelectOption value="center">Centro</IonSelectOption><IonSelectOption value="right">Derecha</IonSelectOption>
                      </IonSelect>
                    </IonItem>
                    <IonItem>
                      <IonSelect label="Mayúsculas" labelPlacement="stacked" value={elemento.transformar} interface="popover" onIonChange={(e) => cambiarE(elemento.id, { transformar: e.detail.value })}>
                        <IonSelectOption value="ninguno">Como viene</IonSelectOption><IonSelectOption value="titulo">Nombre Propio</IonSelectOption>
                        <IonSelectOption value="mayusculas">MAYÚSCULAS</IonSelectOption><IonSelectOption value="minusculas">minúsculas</IonSelectOption>
                      </IonSelect>
                    </IonItem>
                    <IonItem><IonToggle checked={!!elemento.formatoTelefono} onIonChange={(e) => cambiarE(elemento.id, { formatoTelefono: e.detail.checked })}>Formato de teléfono (+52 442 123 4567)</IonToggle></IonItem>
                    <IonButton color="danger" fill="clear" onClick={() => { setP({ ...p, elementos: p.elementos.filter((x) => x.id !== elemento.id) }); setSel(null) }}>
                      <IonIcon slot="start" icon={trashOutline} />Quitar este texto
                    </IonButton>
                  </IonList>
                )}
              </>
            )}
          </div>
        </div>
      </IonContent>
    </IonModal>
  )
}
