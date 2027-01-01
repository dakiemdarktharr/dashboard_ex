import { useEffect, useRef, useState } from 'react'
import mapStill from '../assets/map.webp'
import { nameOf, Thumb, Tile } from '../bits.tsx'
import { aboard, clock, FLIGHTS, flightById, flightNo, hoursInAir, landsAt, leftOnLanding, NOW, tonnes, verdict } from '../domain.ts'
import { go, setState, setUi, useShift, useUi } from '../store.ts'

const END = 41
export function MapPage({ flightId }: { flightId: string }) {
  const s = useShift(), { time } = useUi(), f = flightById(flightId)!, on = aboard(s.loads, f.id), [playing, setPlaying] = useState(false), now = useRef(time); now.current = time
  const lands = landsAt(f, s.detour), state = (x: typeof f) => { const l = landsAt(x, s.detour); return time < x.leaves ? 'At the gate' : time < l ? 'Flying' : 'Landed' }
  useEffect(() => {
    if (!playing) return
    let raf = 0, last = performance.now()
    const step = (stamp: number) => {
      // A frame already in progress can be timestamped before Play was pressed.
      const t = Math.max(last, stamp), n = now.current + ((t - last) / 1000) * 1.9
      last = t
      if (n >= END) { setUi({ time: END }); setPlaying(false); return }
      setUi({ time: n }); raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf)
  }, [playing])
  return (
    <div className="grid g-map">
      <Tile tone="leaf" area="world" label="Map of tonight's flights" under={<img className="still" src={mapStill} alt="" />}>
        <h1 className="time">{clock(time)}</h1>
        <div className="mapbox" data-map="" />
        <div className="pins">
          <span className="pin hub" data-pin="hub">Muscat</span>
          {FLIGHTS.map(x => <button key={x.id} type="button" className={`pin at-${x.city.toLowerCase()}`} data-pin={x.id} aria-pressed={x.id === f.id} onClick={() => go(`#/map/${x.id}`)}>{x.city}</button>)}
        </div>
        <div className="scrub">
          <button type="button" className="btn round" aria-label={playing ? 'Pause the night' : 'Play the night'} onClick={() => { if (time >= END) setUi({ time: NOW }); setPlaying(!playing) }}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M7 5h4v14H7zM14 5h4v14h-4z" fill="currentColor" /> : <path d="M8.5 4.5v15l12-7.5z" fill="currentColor" />}</svg></button>
          <label className="range"><span className="sr">Time</span><input type="range" min={NOW} max={END} step={1 / 12} value={time} style={{ '--p': `${((time - NOW) / (END - NOW)) * 100}%` } as React.CSSProperties} aria-valuetext={clock(time)} onChange={e => { setPlaying(false); setUi({ time: Number(e.target.value) }) }} /></label>
        </div>
      </Tile>
      <Tile tone="paper" area="flight" label={`Flight to ${f.city}`}>
        <h2>{f.city}</h2>
        <dl className="facts"><div><dt>Flight</dt><dd>{flightNo(f.id)}</dd></div><div><dt>Now</dt><dd>{state(f)}</dd></div><div><dt>Leaves</dt><dd>{clock(f.leaves)}</dd></div><div><dt>Lands</dt><dd>{clock(lands)}</dd></div><div><dt>In the air</dt><dd>{hoursInAir(f, s.detour).toFixed(1)} h</dd></div><div><dt>Aboard</dt><dd>{tonnes(on).toFixed(1)} t</dd></div></dl>
        {f.storm && <fieldset className="route" disabled={s.released.includes(f.id)}><legend>Storm in the Bay of Bengal</legend><div>
          <label><input type="radio" name="route" checked={!s.detour} onChange={() => setState(x => x.released.includes(f.id) ? x : { ...x, detour: false })} /><span>Straight through</span></label>
          <label><input type="radio" name="route" checked={s.detour} onChange={() => setState(x => x.released.includes(f.id) ? x : { ...x, detour: true })} /><span>Fly around it</span></label></div></fieldset>}
        {on.length ? <ul className="decay">{on.map(l => { const end = leftOnLanding(l, s.detour), h = l.fresh - (time - NOW); return <li key={l.id}><a href={`#/shipments/${l.id}`}><Thumb kind={l.kind} /><b>{nameOf(l.kind)}</b><span className={`bar ${verdict(end)}`}><i style={{ transform: `scaleX(${l.fresh > 0 ? Math.max(0, Math.min(1, h / l.fresh)) : 0})` }} /></span><span className="num">{h > 0 ? `${Math.floor(h)} h` : 'Spoiled'}</span></a></li> })}</ul> : <p className="none">Nothing aboard yet.</p>}
        <a className="btn dark" href={`#/loading/${f.id}`}><span>Open this flight</span></a>
      </Tile>
    </div>
  )
}
