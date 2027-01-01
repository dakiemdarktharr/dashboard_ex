import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointer } from 'react'
import { Left, leftText, nameOf, Thumb, Tile } from '../bits.tsx'
import { aboard, balance, BAYS, bestPlan, clock, FLIGHTS, flightById, flightNo, freeBay, landsAt, leftOnLanding, MAX_TONNES, moveLoad, problems, startState, STORM_DETOUR, tonnes, verdict, waiting, type Load, type Problem, type State } from '../domain.ts'
import { stageRef } from '../stage-ref.ts'
import { getState, go, parseRoute, setState, setUi, swap, useShift, useUi } from '../store.ts'
import planeStill from '../assets/plane.webp'

const SAY: Record<Problem, [string, string]> = {
  empty: ['Empty plane', 'Nothing is aboard yet.'], storm: ['Storm on the route', `Flying around it adds ${STORM_DETOUR} hours.`], spoils: ['Something will spoil', 'Take off the load marked Spoils.'],
  heavy: ['Too heavy', `Take loads off until it is under ${MAX_TONNES} t.`], nose: ['Nose-heavy', 'Move weight towards the tail.'], tail: ['Tail-heavy', 'Move weight towards the nose.'],
}
const COLOUR: Record<string, string> = { mango: '#ffb41f', tulip: '#ff5c8a', tuna: '#23456e', strawberry: '#e3122f', oyster: '#b9a3c9', avocado: '#7fae3a', vaccine: '#7cc7cf', pineapple: '#e88f1c' }

/** Drag with a mouse at once, or with a finger after a short hold. A plain click does the obvious move. */
function useCarry(s: State, onBay: (b: number | null) => void) {
  const live = useRef<{ id: string; bay: number | null; pointer: number; x: number; y: number; on: boolean; timer: number; el: HTMLElement } | null>(null), moved = useRef(false), [held, setHeld] = useState<string | null>(null)
  const begin = () => { const d = live.current; if (!d || d.on || !stageRef.current) return; d.on = true; moved.current = true; setHeld(d.id); document.documentElement.classList.add('carrying'); stageRef.current.grab(d.id, d.x, d.y) }
  const end = (drop: boolean) => {
    const d = live.current; if (!d) return; clearTimeout(d.timer); live.current = null
    // The captured pointer can still click a replacement button after cancellation.
    if (!drop) moved.current = true
    if (!d.on) return
    document.documentElement.classList.remove('carrying'); setHeld(null); onBay(null)
    const bay = stageRef.current?.release(d.id) ?? null
    if (drop) setState(st => {
      // Another tab may have moved the load while the write was waiting for the lock.
      const current = st.loads.find(x => x.id === d.id)
      return current?.bay === d.bay ? moveLoad(st, d.id, bay) : st
    })
  }
  // React may reuse the same bay button for another load or flight.
  useLayoutEffect(() => {
    const d = live.current
    if (d && (!d.el.isConnected || d.el.dataset.load !== d.id)) end(false)
  })
  useLayoutEffect(() => () => end(false), [])
  // A stationary pointer can cross bays when the page moves underneath it.
  useLayoutEffect(() => {
    if (!held) return
    const track = () => {
      const d = live.current
      if (d?.on) onBay(stageRef.current?.moveTo(d.x, d.y) ?? null)
    }
    addEventListener('scroll', track); addEventListener('resize', track)
    return () => { removeEventListener('scroll', track); removeEventListener('resize', track) }
  }, [held, onBay])
  const hand = (l: Load) => ({
    onPointerDown: (e: RPointer<HTMLElement>) => {
      if (live.current || e.button || s.released.includes(l.flight)) return // one load at a time, whatever a second finger does
      const el = e.currentTarget, touch = e.pointerType !== 'mouse'
      live.current = { id: l.id, bay: l.bay, pointer: e.pointerId, x: e.clientX, y: e.clientY, on: false, el, timer: touch ? window.setTimeout(begin, 220) : 0 }; moved.current = false; el.setPointerCapture(e.pointerId)
      const stop = (ev: TouchEvent) => { if (live.current?.on) ev.preventDefault() }; el.addEventListener('touchmove', stop, { passive: false }); const off = () => { el.removeEventListener('touchmove', stop) }; el.addEventListener('pointerup', off, { once: true }); el.addEventListener('pointercancel', off, { once: true })
    },
    onPointerMove: (e: RPointer<HTMLElement>) => {
      const d = live.current; if (d?.pointer !== e.pointerId) return
      if (!d.on) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 6) return
        // Ignore the click synthesized after a swipe or a drag without a 3D stage.
        if (e.pointerType !== 'mouse' || !stageRef.current) { end(false); return }
        d.x = e.clientX; d.y = e.clientY; begin(); return
      }
      d.x = e.clientX; d.y = e.clientY
      onBay(stageRef.current?.moveTo(d.x, d.y) ?? null)
    },
    onPointerUp: (e: RPointer<HTMLElement>) => { if (live.current?.pointer === e.pointerId) end(true) }, onPointerCancel: (e: RPointer<HTMLElement>) => { if (live.current?.pointer === e.pointerId) end(false) },
    onPointerEnter: () => stageRef.current?.hover(l.id), onPointerLeave: () => stageRef.current?.hover(null), onFocus: () => stageRef.current?.hover(l.id), onBlur: () => stageRef.current?.hover(null),
    onContextMenu: (e: React.MouseEvent) => { if (live.current) e.preventDefault() },
  })
  return { hand, held, moved }
}

export function Loading({ flightId }: { flightId: string }) {
  const s = useShift(), { off: flying } = useUi(), f = flightById(flightId)!, on = aboard(s.loads, f.id), off = waiting(s.loads, f.id), out = s.released.includes(f.id) && flying !== f.id, leaving = !!flying
  const [over, setOver] = useState<number | null>(null), { hand, held, moved } = useCarry(s, setOver)
  // while one plane leaves and the next arrives, the words that belong to them wait
  const [at, setAt] = useState(flightId), swapping = at !== flightId
  useEffect(() => { const t = setTimeout(() => setAt(flightId), stageRef.current && !stageRef.current.calm ? 760 : 0); return () => clearTimeout(t) }, [flightId])
  const probs = problems(s, f), b = balance(on), t = tonnes(on), left = FLIGHTS.filter(x => !s.released.includes(x.id))
  const suggested = bestPlan(s, f)
  const canPlan = s.loads.some(l => l.flight === f.id && suggested.get(l.id) !== l.bay)
  const planLabel = [...suggested.values()].some(bay => bay !== null) ? 'Load it for me' : 'Unload spoiled cargo'
  // A direct route through the storm cannot be released, even if its cargo would last.
  const needsBooking = !on.length && !off.some(l => verdict(leftOnLanding(l, true)) !== 'Spoils')
  const fits = off.some(l => verdict(leftOnLanding(l, s.detour)) !== 'Spoils' && on.length < BAYS && t + l.tonnes <= MAX_TONNES)
  const ready = !probs.length, full = !out && !leaving && on.length === BAYS && off.length > 0
  const [blocked, setBlocked] = useState<string | null>(null)
  useEffect(() => { setBlocked(null) }, [flightId, full])

  const click = (l: Load, e: React.MouseEvent) => {
    if ((moved.current && e.detail !== 0) || out || leaving) return
    if (full && l.bay === null) {
      setBlocked(l.id)
      document.getElementById('full-bays')?.scrollIntoView({ block: 'nearest' })
      return
    }
    setState(st => {
      const current = st.loads.find(item => item.id === l.id)
      if (!current || current.bay !== l.bay) return st
      return moveLoad(st, l.id, current.bay === null ? freeBay(st, current) : null)
    }, () => {
      if (e.detail === 0) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-load="${l.id}"]`)?.focus({ preventScroll: true })) // keyboard: stay with the load
    })
  }
  const plan = () => setState(st => {
    if (st.released.includes(f.id)) return st
    const p = bestPlan(st, f)
    return { ...st, loads: st.loads.map(l => (p.has(l.id) ? { ...l, bay: p.get(l.id)! } : l)) }
  })
  const release = () => {
    if (leaving || problems(getState(), f).length) return
    const done = () => { setUi({ off: null }); const next = FLIGHTS.find(x => !getState().released.includes(x.id)), at = parseRoute(location.hash, getState()); if (next && at.page === 'loading' && at.flight === f.id) go(`#/loading/${next.id}`) }
    setState(st => {
      if (st.released.includes(f.id) || problems(st, f).length) return st
      return { ...st, released: [...st.released, f.id] }
    }, () => {
      const at = parseRoute(location.hash, s)
      if (at.page !== 'loading' || at.flight !== f.id) return
      swap(`#/loading/${f.id}`); setUi({ off: f.id })
      if (stageRef.current) stageRef.current.takeOff(done); else done()
    })
  }
  const [head, line] = needsBooking ? ['Empty plane', `Book a load for ${f.city} in Shipments.`] : out ? ['Released', `Lands at ${clock(landsAt(f, s.detour))}.`] : ready ? (fits ? ['Ready to go', 'There is still room for more.'] : ['Ready to go', `${on.length} loads, level and in time.`]) : SAY[probs[0]]

  return (
    <div className={`grid g-loading ${leaving ? 'flying' : swapping ? 'swapping' : ''}`}>
      <Tile tone="guava" area="hero" label={`Plane to ${f.city}`} under={<h1 className="city" style={{ '--len': f.city.length } as React.CSSProperties}>{f.city}</h1>}>
        <dl className="when"><div><dt>Flight</dt><dd>{flightNo(f.id)}</dd></div><div><dt>Leaves</dt><dd>{clock(f.leaves)}</dd></div><div><dt>Lands</dt><dd>{clock(landsAt(f, s.detour))}</dd></div></dl>
        {!out && <div className="weigh">
          <p className="big">{t.toFixed(1)} <span>of {MAX_TONNES} t</span></p>
          <svg viewBox="0 0 160 44" role="img" aria-label={Math.abs(b) <= 0.5 ? 'The plane is level' : b > 0 ? 'The plane is nose-heavy' : 'The plane is tail-heavy'}><path d="M80 24 92 42H68Z" fill="#2b0f1a" /><g style={{ transform: `rotate(${b * 5.5}deg)` }} className="beam"><rect x="4" y="18" width="152" height="6" rx="3" fill="#2b0f1a" /><circle cx={80 + b * 28} cy="11" r="9" fill={Math.abs(b) <= 0.5 ? '#0b5d45' : '#fffaf7'} stroke="#2b0f1a" strokeWidth="2.5" /></g></svg>
          <p className="level">{Math.abs(b) <= 0.5 ? 'Level' : b > 0 ? 'Nose-heavy' : 'Tail-heavy'}</p>
        </div>}
        {out && <div className={`sent n${on.length}`}>{on.map(l => <a key={l.id} href={`#/shipments/${l.id}`} aria-label={`${nameOf(l.kind)}, ${l.id}`} className="spot" data-good={l.kind} data-key={l.id} onPointerEnter={() => stageRef.current?.hover(l.id)} onPointerLeave={() => stageRef.current?.hover(null)}><Thumb kind={l.kind} /></a>)}</div>}
        <div className="planebox" data-plane="">
          {!out && <img className="still" src={planeStill} alt="" />}
          {!out && <ol className="bays" aria-label="Cargo bays, from nose to tail">
            {Array.from({ length: BAYS }, (_, i) => {
              const l = on.find(x => x.bay === i), h = l ? leftOnLanding(l, s.detour) : 0
              return <li key={i} data-bay={i} style={{ gridColumn: BAYS - i }} className={over === i ? 'over' : ''}>
                {l ? <button type="button" className={`bay ${verdict(h)} ${held === l.id ? 'held' : ''}`} {...hand(l)} data-load={l.id} onClick={e => click(l, e)} aria-label={`Bay ${i + 1}: ${nameOf(l.kind)} ${l.tonnes} t ${leftText(h)}. Take off the plane`}>
                  <Thumb kind={l.kind} /><b>{nameOf(l.kind)}</b> <span>{l.tonnes} t</span> <Left hours={h} />
                </button> : <span className="bay none">Bay {i + 1}</span>}
              </li>
            })}
          </ol>}
        </div>
      </Tile>

      <Tile tone="leaf" area="wait" label="Waiting loads">
        <h2>{out ? 'In the air' : off.length ? 'Waiting' : on.length ? 'All aboard' : 'No bookings'}</h2>
        {full && <p id="full-bays" role="status">{blocked && off.some(l => l.id === blocked) && `${blocked} is still waiting. `}All {BAYS} bays are full. Take a load off first.</p>}
        <ul className={`queue n${Math.min(8, (out ? on : off).length)}`} style={{ '--n': (out ? on : off).length } as React.CSSProperties}>
          {(out ? on : off).map(l => { const h = leftOnLanding(l, s.detour); return <li key={l.id}>
            {out ? <a className="load" href={`#/shipments/${l.id}`}><span className="pic"><Thumb kind={l.kind} /></span><span className="what"><b>{nameOf(l.kind)}</b><span>{l.tonnes} t</span><Left hours={h} /></span></a>
              : <button type="button" className={`load ${held === l.id ? 'held' : ''}`} {...hand(l)} data-load={l.id} onClick={e => click(l, e)} disabled={leaving} aria-describedby={full ? 'full-bays' : undefined} aria-label={`${nameOf(l.kind)} ${l.tonnes} t ${leftText(h)}. ${full ? 'No free bay' : 'Put on the plane'}`}>
                <span className="spot" data-good={l.kind} data-key={l.id}><Thumb kind={l.kind} /></span><span className="what"><b>{nameOf(l.kind)}</b> <span>{l.tonnes} t</span> <Left hours={h} /></span>
              </button>}
          </li> })}
        </ul>
      </Tile>

      <Tile tone="paper" area="deps" label="Departures">
        <h2>Tonight</h2>
        <ul className="flights">{FLIGHTS.map(x => {
          const a = aboard(s.loads, x.id), w = waiting(s.loads, x.id).length, gone = s.released.includes(x.id), word = gone ? 'Released' : !problems(s, x).length && !w ? 'Ready' : w ? `${w} waiting` : SAY[problems(s, x)[0]][0]
          return <li key={x.id}><a href={`#/loading/${x.id}`} aria-current={x.id === f.id ? 'true' : undefined}>
            <b>{x.city}</b><span>{clock(x.leaves)}</span>
            <span className="mini" aria-hidden="true">{Array.from({ length: BAYS }, (_, i) => { const l = a.find(q => q.bay === BAYS - 1 - i); return <i key={i} className={l ? 'full' : ''} style={l ? { background: COLOUR[l.kind] } : undefined} /> })}</span>
            <span className="word">{word}</span></a></li>
        })}</ul>
      </Tile>

      <Tile tone="ink" area="act" label="Release">
        <div aria-live="polite"><h2>{head}</h2><p>{line}</p></div>
        <div className="buttons">
          {out ? (left.length ? <button className="btn loud" onClick={() => { setUi({ time: Math.min(40, f.leaves + 1) }); go(`#/map/${f.id}`) }}><span>See it on the map</span></button> : <button className="btn loud" onClick={() => { setState(st => st.released.length === FLIGHTS.length ? startState(st) : st, () => go('#/loading/MY204')) }}><span>Start a new shift</span></button>)
            : ready ? <button className="btn loud" onClick={release} disabled={leaving}><span>Release flight</span></button>
              : probs[0] === 'storm' ? <button className="btn loud" onClick={() => setState(st => st.released.includes(f.id) ? st : { ...st, detour: true })}><span>Fly around it</span></button>
                : !needsBooking && canPlan && <button className="btn loud" onClick={plan}><span>{planLabel}</span></button>}
          {!out && canPlan && (ready || probs[0] === 'storm') && <button className="btn quiet" onClick={plan} disabled={leaving}><span>{planLabel}</span></button>}
        </div>
      </Tile>
    </div>
  )
}
