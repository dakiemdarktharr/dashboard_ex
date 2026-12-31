import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { aboard, balance, flightById, FLIGHTS, hoursInAir } from './domain.ts'
import { Mark } from './bits.tsx'
import { stageRef, useStageReady } from './stage-ref.ts'
import { parseRoute, useHash, useShift, useUi, type Route } from './store.ts'
import { Loading } from './pages/Loading.tsx'
import { MapPage } from './pages/Map.tsx'
import { Shipments } from './pages/Shipments.tsx'
import { Shipment } from './pages/Shipment.tsx'
import { Book } from './pages/Book.tsx'
import { Reports } from './pages/Reports.tsx'
import { Tiles } from './Tiles.tsx'
import type { Scene } from './three/stage.ts'

const NAV = [['loading', 'Loading'], ['map', 'Map'], ['shipments', 'Shipments'], ['reports', 'Reports']] as const
const section = (r: Route) => (r.page === 'shipment' || r.page === 'book' ? 'shipments' : r.page)
const scrolls = new Map<string, number>()

export function App() {
  const s = useShift(), ui = useUi(), hash = useHash(), route = parseRoute(hash, s)
  const [shown, setShown] = useState(route), [leaving, setLeaving] = useState(false), ready = useStageReady(), latest = useRef(route); latest.current = route
  const same = shown.page === route.page && (route.page !== 'shipment' || (shown.page === 'shipment' && shown.id === route.id)), kept = useRef(route), viewHash = useRef(hash)
  const lost = kept.current.page === 'shipment' && !s.loads.some(l => l.id === (kept.current as { id: string }).id) // another tab started a new shift
  const view = same || lost ? route : kept.current

  if (same) kept.current = route

  // Old words fade, then the tiles slide to their new places while the 3D cargo travels across.
  useEffect(() => {
    if (same) { setLeaving(false); viewHash.current = hash; return }
    scrolls.set(viewHash.current, scrollY); setLeaving(true)
    const t = setTimeout(() => { viewHash.current = location.hash; kept.current = latest.current; setShown(latest.current); setLeaving(false) }, 110)
    return () => clearTimeout(t)
  }, [same, route.page, hash])
  const back = useRef(false)
  // Every visited step is marked. A step without a mark is new, so it opens at the top; a marked one was reached with Back or Forward.
  useEffect(() => { history.scrollRestoration = 'manual'; const f = () => { back.current = !!history.state; if (!history.state) history.replaceState({ visited: true }, '') }; f(); back.current = false; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const viewKey = view.page + (view.page === 'shipment' ? view.id : '')
  const first = useRef(true)
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return }
    scrollTo(0, back.current ? scrolls.get(location.hash) ?? 0 : 0); back.current = false
    document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true })
  }, [viewKey])

  const title = view.page === 'loading' ? `${flightById(view.flight)!.city}, Loading` : view.page === 'shipment' ? view.id : view.page === 'book' ? 'Book a load' : view.page[0].toUpperCase() + view.page.slice(1)
  useEffect(() => { document.title = `${title} | Mayfly Cargo` }, [title])

  // Tell the 3D stage what this page needs. It finds the places by reading the page itself.
  useLayoutEffect(() => {
    const st = stageRef.current; if (!st) return
    const scene: Scene = { plane: null, map: null, stacks: null, age: ui.age }
    if (view.page === 'loading' && !s.released.includes(view.flight)) { const on = aboard(s.loads, view.flight); scene.plane = { flight: view.flight, balance: balance(on), goods: on.map(l => ({ key: l.id, kind: l.kind, bay: l.bay! })) } }
    if (view.page === 'map') scene.map = { picked: view.flight, detour: s.detour, at: Object.fromEntries(FLIGHTS.map(f => [f.id, Math.min(1, Math.max(0, (ui.time - f.leaves) / hoursInAir(f, s.detour)))])) }
    if (view.page === 'reports') scene.stacks = { family: ui.family, night: ui.night }
    if (!st.flying) st.sync(scene)
  })

  return (
    <>
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.querySelector<HTMLElement>('main')?.focus() }}>Skip to content</a>
      <Tiles view={viewKey} />
      <header className="top">
        <a className="logo" href="#/loading" aria-label="Mayfly Cargo, home"><Mark /><span>Mayfly Cargo</span></a>
        <nav aria-label="Main">{NAV.map(([id, name]) => <a key={id} href={`#/${id}`} aria-current={section(route) === id ? 'page' : undefined}><span>{name}</span></a>)}</nav>
        <p className="clock">Muscat 22:00</p>
      </header>
      <main id="main" tabIndex={-1} className={`page ${view.page} ${leaving ? 'leaving' : ''} ${ready === 'off' ? 'flat' : ''}`} key={viewKey}>
        {view.page === 'loading' && <Loading flightId={view.flight} />}
        {view.page === 'map' && <MapPage flightId={view.flight} />}
        {view.page === 'shipments' && <Shipments kind={view.kind} q={view.q} sort={view.sort} />}
        {view.page === 'shipment' && <Shipment id={view.id} />}
        {view.page === 'book' && <Book />}
        {view.page === 'reports' && <Reports />}
      </main>
      <Loader />
    </>
  )
}

const FRUIT = ['#ffb41f', '#e3122f', '#ffd23c', '#7fae3a', '#ff5c8a', '#23456e']
/** A two-second look at a plane being filled, while the real one is built behind it. */
function Loader() {
  const ready = useStageReady(), [gone, setGone] = useState(false), [up, setUp] = useState(false), start = useRef(performance.now())
  // Nothing under the loading screen can be reached. This runs on every draw, because a new address brings a new <main>.
  useLayoutEffect(() => { for (const el of document.querySelectorAll('.skip, .top, #main')) el.toggleAttribute('inert', !up) })
  useEffect(() => {
    if (up) { if (ready === 'on') stageRef.current?.replay(); return } // the loading screen has lifted already, so the 3D comes in late
    const lift = () => { setUp(true); setTimeout(() => stageRef.current?.replay(), 120); setTimeout(() => setGone(true), 650) }
    const cap = setTimeout(lift, 4000 - (performance.now() - start.current) + 0); if (ready === 'wait') return () => clearTimeout(cap)
    clearTimeout(cap); const t = setTimeout(lift, ready === 'off' ? 0 : Math.max(0, 2000 - (performance.now() - start.current))); return () => clearTimeout(t)
  }, [ready])
  if (gone) return null
  return (
    <div className={`loader ${up ? 'up' : ''}`} role="status" aria-label="Loading">
      <svg viewBox="0 0 400 150" aria-hidden="true">
        <path d="M14 20h26l40 38H316v66H112C62 124 26 96 14 58Z" fill="#fffaf7" />
        <path d="M14 20h26l40 38H34Z" fill="#0b5d45" /><rect x="104" y="66" width="212" height="46" rx="8" fill="#ffc4d1" />
        {FRUIT.map((c, i) => <g key={c} className="roll" style={{ animationDelay: `${0.12 + i * 0.2}s` }}><circle cx={124 + i * 34} cy="97" r="14" fill={c} /></g>)}
        <g className="nose"><path d="M316 58c44 0 72 20 72 40 0 16-26 26-72 26Z" fill="#fffaf7" /><circle cx="386" cy="98" r="6" fill="#2b0f1a" /></g>
        <circle cx="150" cy="132" r="12" fill="#2b0f1a" /><circle cx="180" cy="132" r="12" fill="#2b0f1a" /><circle cx="292" cy="132" r="10" fill="#2b0f1a" />
      </svg>
    </div>
  )
}
