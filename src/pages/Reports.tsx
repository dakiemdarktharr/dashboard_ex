import { useEffect, useState } from 'react'
import { Tile } from '../bits.tsx'
import { aboard, FAMILIES, FLIGHTS, MAX_TONNES, NIGHTS, toCsv, tonnes } from '../domain.ts'
import { setUi, useShift, useUi } from '../store.ts'

const SWATCH = { Fruit: '#ffb41f', Fish: '#ff5c8a', Flowers: '#fff3ea', Medicine: '#3fa27f' }
export function Reports() {
  const s = useShift(), { family, night } = useUi(), [pin, setPin] = useState<number | null>(null)
  useEffect(() => () => setUi({ family: null, night: null }), [])
  const pick = night === null ? null : NIGHTS[night], of = (n: (typeof NIGHTS)[number]) => (family ? n.tonnes[family] : n.total)
  const sum = pick ? of(pick) : NIGHTS.reduce((a, n) => a + of(n), 0), most = Math.max(...NIGHTS.map(n => n.spoiled)), mean = NIGHTS.reduce((a, n) => a + n.spoiled * n.total, 0) / NIGHTS.reduce((a, n) => a + n.total, 0)
  const onTime = NIGHTS.reduce((a, n) => a + n.onTime, 0)
  const save = () => {
    const rows = [['Night', ...FAMILIES.map(f => `${f} (t)`), 'Total (t)', 'Spoiled (%)', 'Flights on time'], ...NIGHTS.map(n => [n.label, ...FAMILIES.map(f => n.tonnes[f]), n.total, n.spoiled, n.onTime])]
    const url = URL.createObjectURL(new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = 'mayfly-nights.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <div className="grid g-reports">
      <Tile tone="ink" area="nights" label="Tonnes flown each night">
        <div className="nighthead"><div><h1>{family ?? 'Freight'} flown</h1><p className="big">{sum.toLocaleString('en')} t</p></div>
          <p className="which">{pick ? `${pick.day} ${pick.label}` : '1 to 14 March'}</p></div>
        <div className="stackbox"><div className="stackspot" data-stacks="" />
          <div className="cols">{NIGHTS.map((n, i) => <button key={i} type="button" aria-pressed={pin === i} aria-label={`${n.label}, ${of(n)} tonnes`} onPointerEnter={e => { if (e.pointerType === 'mouse') setUi({ night: i }) }} onPointerLeave={e => { if (e.pointerType === 'mouse') setUi({ night: pin }) }} onClick={() => { const p = pin === i ? null : i; setPin(p); setUi({ night: p }) }}><i className="flatbar" style={{ height: `${of(n) / 2}%` }} /><span>{i + 1}</span></button>)}</div></div>
      </Tile>
      <Tile tone="paper" area="fam" label="Goods">
        <h2>Goods</h2>
        <ul className="fams">{[null, ...FAMILIES].map(f => { const t = f ? (pick ? pick.tonnes[f] : NIGHTS.reduce((a, n) => a + n.tonnes[f], 0)) : pick ? pick.total : NIGHTS.reduce((a, n) => a + n.total, 0); return <li key={f ?? 'all'}><button type="button" aria-pressed={family === f} onClick={() => setUi({ family: f })}><i style={{ background: f ? SWATCH[f] : 'conic-gradient(#ffb41f 0 25%,#ff5c8a 0 50%,#fff3ea 0 75%,#3fa27f 0)' }} /><b>{f ?? 'Everything'}</b><span>{t.toLocaleString('en')} t</span></button></li> })}</ul>
      </Tile>
      <Tile tone="guava" area="spoil" label="Spoiled freight">
        <div><h2>Spoiled</h2><p className="big">{(pick ? pick.spoiled : mean).toFixed(1)}%</p></div>
        <div className="drops">{NIGHTS.map((n, i) => <i key={i} className={night === i ? 'on' : ''} style={{ height: `${(n.spoiled / most) * 100}%` }} />)}</div>
      </Tile>
      <Tile tone="mango" area="time" label="Flights on time">
        <div><h2>On time</h2><p className="big">{pick ? `${pick.onTime} of 6` : `${onTime} of 84`}</p></div>
        <div className="ticks">{NIGHTS.map((n, i) => <span key={i} className={night === i ? 'on' : ''}>{Array.from({ length: 6 }, (_, k) => <i key={k} className={k < n.onTime ? '' : 'late'} />)}</span>)}</div>
      </Tile>
      <Tile tone="paper" area="lanes" label="Tonight's planes">
        <div className="lanehead"><h2>Tonight</h2><button type="button" className="btn dark" onClick={save}><span>Download CSV</span></button></div>
        <ul className="lanes">{FLIGHTS.map(f => { const t = tonnes(aboard(s.loads, f.id)); return <li key={f.id}><a href={`#/loading/${f.id}`}><b>{f.city}</b><span className="bar"><i style={{ transform: `scaleX(${Math.min(1, t / MAX_TONNES)})` }} /></span><span className="num">{t.toFixed(1)} t</span></a></li> })}</ul>
      </Tile>
    </div>
  )
}
