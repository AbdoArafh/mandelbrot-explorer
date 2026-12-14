import { useEffect, useRef, useState } from 'react'
import './App.css'

type View = { x: number; y: number; zoom: number }
type Tile = { x: number; y: number; z: number; key: string }
const initial: View = { x: 0.46, y: 0.5, zoom: 1.5 }
const places = [
  { name: 'The whole set', x: 0.46, y: 0.5, zoom: 1.5 },
  { name: 'Seahorse valley', x: (-0.7435 + 2.5) / 4, y: (2 - 0.1314) / 4, zoom: 11 },
  { name: 'Elephant valley', x: (0.275 + 2.5) / 4, y: (2 - 0.008) / 4, zoom: 9 },
  { name: 'Satellite island', x: (-1.768 + 2.5) / 4, y: 0.5, zoom: 10 },
]
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const cache = useRef(new Map<string, HTMLImageElement>())
  const [view, setView] = useState<View>(() => {
    const parts = location.hash.slice(1).split(',').map(Number)
    if (parts.length === 3 && parts.every(Number.isFinite)) return { x: clamp(parts[0], 0, 1), y: clamp(parts[1], 0, 1), zoom: clamp(parts[2], 0, 38) }
    return initial
  })
  const [iterations, setIterations] = useState(512)
  const [palette, setPalette] = useState(0)
  const [status, setStatus] = useState('Connecting to renderer…')
  const [loading, setLoading] = useState(0)
  const [error, setError] = useState('')
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight })
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const resize = () => setSize({ width: innerWidth, height: innerHeight })
    addEventListener('resize', resize)
    const abort = new AbortController()
    fetch('/api/status', { signal: abort.signal }).then(async response => {
      if (!response.ok) throw new Error('Backend unavailable')
      const info = await response.json()
      setStatus(`${info.software ? 'Software OpenGL' : 'GPU'} · ${info.renderer}`)
    }).catch(e => { if (e.name !== 'AbortError') setStatus('Renderer offline · start the Python backend') })
    return () => { removeEventListener('resize', resize); abort.abort() }
  }, [])

  useEffect(() => {
    const timeout = setTimeout(() => history.replaceState(null, '', `#${view.x},${view.y},${view.zoom}`), 200)
    return () => clearTimeout(timeout)
  }, [view])

  useEffect(() => {
    const element = canvas.current!
    const context = element.getContext('2d')!
    const ratio = Math.min(devicePixelRatio, 2)
    element.width = size.width * ratio
    element.height = size.height * ratio
    context.scale(ratio, ratio)
    const scale = 256 * 2 ** view.zoom
    const z = Math.ceil(view.zoom)
    const count = 2 ** z
    const tileWidth = scale / count
    const left = view.x * scale - size.width / 2
    const top = view.y * scale - size.height / 2
    const tiles: Tile[] = []
    for (let y = Math.max(0, Math.floor(top / tileWidth)); y <= Math.min(count - 1, Math.floor((top + size.height) / tileWidth)); y++) {
      for (let x = Math.max(0, Math.floor(left / tileWidth)); x <= Math.min(count - 1, Math.floor((left + size.width) / tileWidth)); x++) {
        tiles.push({ x, y, z, key: `${iterations}/${palette}/${z}/${x}/${y}` })
      }
    }
    tiles.sort((a, b) => Math.hypot(a.x + 0.5 - view.x * count, a.y + 0.5 - view.y * count) - Math.hypot(b.x + 0.5 - view.x * count, b.y + 0.5 - view.y * count))
    const draw = () => {
      context.fillStyle = '#030507'
      context.fillRect(0, 0, size.width, size.height)
      for (const tile of tiles) {
        for (let parentZ = z; parentZ >= 0; parentZ--) {
          const factor = 2 ** (z - parentZ)
          const image = cache.current.get(`${iterations}/${palette}/${parentZ}/${Math.floor(tile.x / factor)}/${Math.floor(tile.y / factor)}`)
          if (image) {
            context.drawImage(image, (tile.x % factor) * 256 / factor, (tile.y % factor) * 256 / factor, 256 / factor, 256 / factor, tile.x * tileWidth - left, tile.y * tileWidth - top, tileWidth + 0.3, tileWidth + 0.3)
            break
          }
        }
      }
    }
    draw()
    const abort = new AbortController()
    const queue = tiles.filter(tile => !cache.current.has(tile.key))
    let remaining = queue.length
    queueMicrotask(() => {
      if (!abort.signal.aborted) { setLoading(remaining); setError('') }
    })
    const worker = async () => {
      while (queue.length && !abort.signal.aborted) {
        const tile = queue.shift()!
        let url = ''
        try {
          const response = await fetch(`/api/tiles/${tile.key}.png`, { signal: abort.signal })
          if (!response.ok) throw new Error(`Tile request failed (${response.status})`)
          url = URL.createObjectURL(await response.blob())
          const image = new Image()
          image.src = url
          await image.decode()
          if (abort.signal.aborted) return
          cache.current.set(tile.key, image)
          while (cache.current.size > 384) cache.current.delete(cache.current.keys().next().value!)
          draw()
        } catch (e) {
          if (!abort.signal.aborted) setError(e instanceof Error ? e.message : 'Tile unavailable')
        } finally {
          if (url) URL.revokeObjectURL(url)
          if (!abort.signal.aborted) setLoading(--remaining)
        }
      }
    }
    for (let i = 0; i < 4; i++) void worker()
    return () => abort.abort()
  }, [view, size, iterations, palette])

  useEffect(() => {
    const element = canvas.current!
    const pointers = new Map<number, { x: number; y: number }>()
    const moveView = (dx: number, dy: number, zoomDelta = 0, anchorX = size.width / 2, anchorY = size.height / 2) => {
      setView(old => {
        const zoom = clamp(old.zoom + zoomDelta, 0, 38)
        const scale = 256 * 2 ** old.zoom
        const nextScale = 256 * 2 ** zoom
        return { x: clamp(old.x - dx / scale + (anchorX - size.width / 2) * (1 / scale - 1 / nextScale), 0, 1), y: clamp(old.y - dy / scale + (anchorY - size.height / 2) * (1 / scale - 1 / nextScale), 0, 1), zoom }
      })
    }
    const wheel = (event: WheelEvent) => { event.preventDefault(); moveView(0, 0, clamp(-event.deltaY * 0.004, -1, 1), event.clientX, event.clientY) }
    const down = (event: PointerEvent) => { element.setPointerCapture(event.pointerId); pointers.set(event.pointerId, { x: event.clientX, y: event.clientY }) }
    const move = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId)
      if (!previous) return
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1]
      if (other) {
        const before = Math.hypot(previous.x - other.x, previous.y - other.y)
        const after = Math.hypot(event.clientX - other.x, event.clientY - other.y)
        if (before > 0 && after > 0) moveView((event.clientX - previous.x) / 2, (event.clientY - previous.y) / 2, Math.log2(after / before), (event.clientX + other.x) / 2, (event.clientY + other.y) / 2)
      } else moveView(event.clientX - previous.x, event.clientY - previous.y)
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    }
    const up = (event: PointerEvent) => pointers.delete(event.pointerId)
    const double = (event: MouseEvent) => moveView(0, 0, 1, event.clientX, event.clientY)
    const key = (event: KeyboardEvent) => {
      if (event.target !== element) return
      const moves: Record<string, [number, number, number]> = { ArrowLeft: [100, 0, 0], ArrowRight: [-100, 0, 0], ArrowUp: [0, 100, 0], ArrowDown: [0, -100, 0], '+': [0, 0, 1], '=': [0, 0, 1], '-': [0, 0, -1] }
      if (moves[event.key]) { event.preventDefault(); moveView(...moves[event.key]) }
    }
    element.addEventListener('wheel', wheel, { passive: false })
    element.addEventListener('pointerdown', down)
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', up)
    element.addEventListener('pointercancel', up)
    element.addEventListener('dblclick', double)
    element.addEventListener('keydown', key)
    return () => {
      element.removeEventListener('wheel', wheel); element.removeEventListener('pointerdown', down)
      element.removeEventListener('pointermove', move); element.removeEventListener('pointerup', up)
      element.removeEventListener('pointercancel', up); element.removeEventListener('dblclick', double); element.removeEventListener('keydown', key)
    }
  }, [size])

  return <main>
    <canvas ref={canvas} tabIndex={0} aria-label="Interactive Mandelbrot explorer. Drag to pan, scroll to zoom. Arrow keys pan and plus or minus zoom." />
    <header><a className="brand" href="#" onClick={e => { e.preventDefault(); setView(initial) }}><span className="mark">∞</span> Mandelbrot<span className="subtitle">EXPLORER</span></a><button onClick={async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setError('Copy the address bar to share this view') } }}>{copied ? 'Link copied' : 'Share view ↗'}</button></header>
    <aside>
      <p className="eyebrow">THE COMPLEX PLANE</p>
      <h1>Endlessly<br />interesting.</h1>
      <p className="intro">Follow the boundary.<br />There’s always more to see.</p>
      <label>Explore a place<select value="" onChange={e => { const place = places[Number(e.target.value)]; setView(place) }}><option value="" disabled>Jump to a destination</option>{places.map((p, i) => <option value={i} key={p.name}>{p.name}</option>)}</select></label>
      <label>Detail<select value={iterations} onChange={e => setIterations(Number(e.target.value))}>{[256, 512, 1024, 2048].map(n => <option key={n} value={n}>{n.toLocaleString()} iterations</option>)}</select></label>
      <div className="palette-label">Color palette</div><div className="palettes">{['Ocean', 'Ember', 'Iris'].map((name, i) => <button key={name} aria-pressed={palette === i} className={`swatch swatch-${i} ${palette === i ? 'selected' : ''}`} onClick={() => setPalette(i)}>{name}</button>)}</div>
      <div className="coordinates"><span>Re <b>{(view.x * 4 - 2.5).toPrecision(13)}</b></span><span>Im <b>{(2 - view.y * 4).toPrecision(13)}</b></span></div>
    </aside>
    <nav aria-label="Zoom controls"><button aria-label="Zoom in" onClick={() => setView(v => ({ ...v, zoom: Math.min(38, v.zoom + 1) }))}>+</button><span>{(2 ** view.zoom).toLocaleString(undefined, { maximumFractionDigits: 1, notation: 'compact' })}×</span><button aria-label="Zoom out" onClick={() => setView(v => ({ ...v, zoom: Math.max(0, v.zoom - 1) }))}>−</button><button className="reset" aria-label="Reset view" onClick={() => setView(initial)}>⌂</button></nav>
    <footer><span className="renderer" title={status}><i className={status.includes('offline') ? 'offline' : ''} />{status}</span><span aria-live="polite">{error || (loading ? `Rendering ${loading} tiles…` : 'Drag to pan · Scroll to zoom')}</span></footer>
  </main>
}
