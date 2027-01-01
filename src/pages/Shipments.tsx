import { useEffect, useState } from 'react'
import { Left, nameOf, Thumb, Tile } from '../bits.tsx'
import { flightById, flightNo, KINDS, leftOnLanding, type Kind, type Load } from '../domain.ts'
import { stageRef } from '../stage-ref.ts'
import { getState, go, parseRoute, swap, useShift } from '../store.ts'

const SORTS: Record<string, [string, (a: Load, b: Load, d: boolean) => number]> = {
  left: ['Spoils first', (a, b, d) => leftOnLanding(a, d) - leftOnLanding(b, d)], weight: ['Heaviest', (a, b) => b.tonnes - a.tonnes],
  to: ['Destination', (a, b) => flightById(a.flight)!.city.localeCompare(flightById(b.flight)!.city)], id: ['Number', (a, b) => Number(a.id.slice(3)) - Number(b.id.slice(3))],
}
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/gu, ' ').toLowerCase().replaceAll('đ', 'd') // đ is a letter of its own, so taking marks off leaves it
const address = (kind: Kind | null, q: string, sort: string) => { const p = new URLSearchParams(); if (kind) p.set('goods', kind); if (q) p.set('q', q); if (sort !== 'left') p.set('sort', sort); const t = p.toString(); return `#/shipments${t ? `?${t}` : ''}` }

export function Shipments({ kind, q, sort }: { kind: Kind | null; q: string; sort: string }) {
  const s = useShift(), [text, setText] = useState(q), [known, setKnown] = useState(q), by = Object.hasOwn(SORTS, sort) ? sort : 'left'
  if (q !== known) { setKnown(q); setText(q) } // the address changed, for example from a link, so the search box follows it
  useEffect(() => {
    if (text === q) return
    // Back or Forward may have changed the entry before this timer is cleaned up.
    const entry = history.state?.mayflyEntry, hash = location.hash
    const save = () => {
      if (history.state?.mayflyEntry === entry && location.hash === hash && parseRoute(hash, getState()).page === 'shipments') swap(address(kind, text, by))
    }
    // Update this history entry before a link or row opens the next one.
    const follow = (e: MouseEvent) => { if (e.target instanceof Element && e.target.closest('a[href^="#/"], tbody tr')) save() }
    const t = setTimeout(save, 180)
    addEventListener('click', follow, true)
    return () => { clearTimeout(t); removeEventListener('click', follow, true) }
  }, [text, q, kind, by])
  const words = plain(text.trim()), hit = (l: Load) => !words || [l.id, nameOf(l.kind), l.from, l.grower, flightById(l.flight)!.city, l.flight, flightNo(l.flight)].some(v => plain(v).includes(words))
  const found = s.loads.filter(hit), rows = found.filter(l => !kind || l.kind === kind).sort((a, b) => SORTS[by][1](a, b, s.detour))
  const where = (l: Load) => (s.released.includes(l.flight) && l.bay !== null ? 'In the air' : l.bay === null ? 'Waiting' : `Bay ${l.bay + 1}`)
  return (
    <div className="grid g-ships">
      <Tile tone="mango" area="shelf" label="Filter by goods">
        <div className="shelfhead"><h1>Shipments</h1><a className="btn loud" href="#/shipments/new"><span>Book a load</span></a></div>
        <ul className="kinds">{KINDS.map(k => { const n = found.filter(l => l.kind === k).length; return <li key={k}><button type="button" aria-pressed={kind === k} disabled={!n && kind !== k} onClick={() => swap(address(kind === k ? null : k, text, by))} onPointerEnter={() => stageRef.current?.hover(`kind-${k}`)} onPointerLeave={() => stageRef.current?.hover(null)}>
          <span className="spot" data-good={k} data-key={`kind-${k}`}><Thumb kind={k} /></span><b>{nameOf(k)}</b><span className="count">{n}</span></button></li> })}</ul>
      </Tile>
      <Tile tone="paper" area="list" label="All shipments">
        <div className="tools">
          <label className="search"><span className="sr">Search shipments</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="m15.5 15.5 5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg><input type="search" value={text} maxLength={40} placeholder="City, grower or number" onChange={e => setText(e.target.value)} /></label>
          <label className="sort"><span>Sort by</span><select value={by} onChange={e => swap(address(kind, text, e.target.value))}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
          <p className="total" aria-live="polite">{rows.length} {rows.length === 1 ? 'load' : 'loads'}</p>
        </div>
        {rows.length ? <table><thead><tr><th>Goods</th><th>Number</th><th>From</th><th>To</th><th className="r">Weight</th><th>On landing</th><th>Place</th></tr></thead>
          <tbody>{rows.map(l => <tr key={l.id} onClick={() => { if (!getSelection()?.toString()) go(`#/shipments/${l.id}`) }}>
            <td className="c-name"><a href={`#/shipments/${l.id}`} onClick={e => e.stopPropagation()}><Thumb kind={l.kind} /><b>{nameOf(l.kind)}</b></a></td><td className="c-id">{l.id}</td><td className="c-from">{l.from}</td><td className="c-to">{flightById(l.flight)!.city}</td><td className="r c-w">{l.tonnes.toFixed(1)} t</td><td className="c-left"><Left hours={leftOnLanding(l, s.detour)} /></td><td className="c-place">{where(l)}</td></tr>)}</tbody></table>
          : <div className="empty"><h2>No loads match</h2><button className="btn dark" onClick={() => { setText(''); swap('#/shipments') }}><span>Show all loads</span></button></div>}
      </Tile>
    </div>
  )
}
