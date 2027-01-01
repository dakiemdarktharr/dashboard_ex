import { useEffect, useRef, useState } from 'react'
import { nameOf, Thumb, Tile } from '../bits.tsx'
import { clock, flightById, flightNo, freeBay, GOODS, hoursLeftAfter, landsAt, leftOnLanding, moveLoad, NOW, verdict, type Load } from '../domain.ts'
import { stageRef } from '../stage-ref.ts'
import { go, setState, setUi, useShift } from '../store.ts'

/** Six hours before the shift and all the way to landing, in half hours. Repeatable for each load. */
function temps(l: Load, end: number) {
  const g = GOODS[l.kind], n = Number(l.id.slice(3)), mid = (g.min + g.max) / 2, room = (g.max - g.min) / 2
  const start = NOW - 6
  return Array.from({ length: Math.ceil((end - start) * 2) + 1 }, (_, i) => {
    const t = Math.min(end, start + i / 2)
    const wave = 0.42 * Math.sin(i * 0.55 + n) + 0.3 * Math.sin(i * 1.37 + n * 2)
    return { t, v: mid + room * (wave + (Math.abs(i - 14) < 2 ? 0.28 : 0)) }
  })
}

export function Shipment({ id }: { id: string }) {
  const s = useShift(), l = s.loads.find(x => x.id === id)!, f = flightById(l.flight)!, lands = landsAt(f, s.detour), end = leftOnLanding(l, s.detour), out = s.released.includes(f.id), g = GOODS[l.kind]
  // Restored loads may expire well before landing, even at the start of the shift.
  const [preview, setPreview] = useState<number | 'landing'>(0)
  const max = Math.max(Math.round(l.fresh * 1.25), Math.ceil(lands - NOW))
  const elapsed = preview === 'landing' ? lands - NOW : Math.min(preview, max), hours = Math.round(elapsed)
  const age = l.fresh > 0 ? Math.min(1.25, elapsed / l.fresh) : 1.25, left = hoursLeftAfter(l, elapsed)
  const when = Math.abs(elapsed - hours) > 1e-6 ? `At ${clock(NOW + elapsed)}` : hours ? `In ${hours} ${hours === 1 ? 'hour' : 'hours'}` : 'Now', drag = useRef<number | null>(null)
  useEffect(() => { setUi({ age }) }, [age])
  useEffect(() => () => setUi({ age: 0 }), [])
  const pts = temps(l, lands), lo = g.min - 1.5, hi = g.max + 1.5, X = (t: number) => ((t - pts[0].t) / (lands - pts[0].t)) * 600, Y = (v: number) => 150 - ((v - lo) / (hi - lo)) * 150
  const steps: [string, string][] = [[l.from, 'Picked up'], ['Muscat', out && l.bay !== null ? 'Left' : l.bay === null ? 'Waiting' : `In bay ${l.bay + 1}`], [f.city, `Lands ${clock(lands)}`]]
  const bay = l.bay ?? freeBay(s, l)
  const place = () => {
    const target = `#/loading/${f.id}`
    if (l.bay !== null || bay === null) return go(target)
    const here = location.hash
    setState(x => {
      const current = x.loads.find(item => item.id === l.id)
      return current?.bay === null ? moveLoad(x, l.id, freeBay(x, current)) : x
    }, () => { if (location.hash === here) go(target) })
  }
  return (
    <div className="grid g-ship">
      <Tile tone="guava" area="show" label={nameOf(l.kind)} under={<h1 className="city" style={{ '--len': nameOf(l.kind).length } as React.CSSProperties}>{nameOf(l.kind)}</h1>}>
        <a className="backlink" href="#/shipments"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5 7.5 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg><span>Shipments</span></a>
        <div className="big3d" data-good={l.kind} data-key={l.id} data-ages="" onPointerDown={e => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); stageRef.current?.hover(null) }} onPointerMove={e => { if (drag.current !== null) { stageRef.current?.spin(l.id, e.clientX - drag.current); drag.current = e.clientX } }} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}><Thumb kind={l.kind} /></div>
        <div className="ripen">
          <p className="big" aria-live="polite">{left === null ? 'Spoiled' : `${left} h left`}</p>
          <label className="range"><span>{when}</span><input type="range" min={0} max={max} step={1} value={hours} aria-label="Hours from now" aria-valuetext={when} style={{ '--p': `${(hours / max) * 100}%` } as React.CSSProperties} onChange={e => setPreview(Number(e.target.value))} /></label>
          <button type="button" className="btn line" onClick={() => setPreview('landing')}><span>Show at landing</span></button>
        </div>
      </Tile>
      <Tile tone="paper" area="info" label="Details">
        <h2>{l.id}</h2>
        <dl className="facts"><div><dt>Grower</dt><dd>{l.grower}</dd></div><div><dt>Weight</dt><dd>{l.tonnes.toFixed(1)} t</dd></div><div><dt>Flight</dt><dd>{flightNo(f.id)}</dd></div><div><dt>On landing</dt><dd>{verdict(end) === 'Spoils' ? 'Spoiled' : `${Math.floor(end)} h left`}</dd></div></dl>
        <ol className="trip">{steps.map(([a, b], i) => <li key={i} className={i === 0 || (i === 1 && out) ? 'done' : i === 1 ? 'here' : ''}><b>{a}</b><span>{b}</span></li>)}</ol>
        {out && l.bay === null ? <p className="none">This flight left without it.</p> : <button className="btn loud" onClick={() => { if (out) { setUi({ time: Math.min(41, f.leaves + 1) }); go(`#/map/${f.id}`) } else place() }}><span>{out ? 'See it on the map' : bay === null ? 'Plane full · View bays' : l.bay === null ? 'Put on the plane' : 'See it on the plane'}</span></button>}
      </Tile>
      <Tile tone="leaf" area="temp" label="Temperature">
        <div className="temphead"><h2>Temperature</h2><p>{pts[12].v.toFixed(1)} °C <span>now</span></p></div>
        <div className="chart"><svg viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label={`Kept between ${g.min} and ${g.max} degrees the whole way`}>
          <rect x="0" y={Y(g.max)} width="600" height={Y(g.min) - Y(g.max)} fill="#17775a" /><path d={pts.slice(12).map((p, i) => `${i ? 'L' : 'M'}${X(p.t)} ${Y(p.v)}`).join('')} fill="none" stroke="#8fc7b2" strokeWidth="3" strokeDasharray="7 7" vectorEffect="non-scaling-stroke" /><path d={pts.slice(0, 13).map((p, i) => `${i ? 'L' : 'M'}${X(p.t)} ${Y(p.v)}`).join('')} fill="none" stroke="#ffd23c" strokeWidth="4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>
          <span className="lim" style={{ top: `${Y(g.max) / 1.5}%` }}>{g.max} °C</span><span className="lim low" style={{ top: `${Y(g.min) / 1.5}%` }}>{g.min} °C</span></div>
        <div className="axis"><span>{clock(pts[0].t)}</span><span>{clock(lands)}</span></div>
      </Tile>
    </div>
  )
}
