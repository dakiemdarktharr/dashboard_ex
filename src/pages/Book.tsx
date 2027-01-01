import { useLayoutEffect, useRef, useState } from 'react'
import { nameOf, Thumb, Tile } from '../bits.tsx'
import { book, checkDraft, FLIGHTS, GOODS, KINDS, MAX_LOADS, type Draft, type Kind } from '../domain.ts'
import { stageRef } from '../stage-ref.ts'
import { go, parseRoute, setState, useShift } from '../store.ts'

export function Book() {
  const s = useShift(), open = FLIGHTS.filter(f => !s.released.includes(f.id)), [kind, setKind] = useState<Kind>('mango'), [tonnes, setTonnes] = useState('3.0'), [from, setFrom] = useState(''), [grower, setGrower] = useState(''), [picked, setCity] = useState(''), [tried, setTried] = useState(false), [failure, setFailure] = useState('')
  const city = (open.find(f => f.city === picked) ?? open[0])?.city ?? '' // the picked flight may leave while the form is open
  const draft: Draft = { kind, tonnes: Number(tonnes.replace(',', '.')), from, grower, city }, err = tried ? checkDraft(draft) : {}
  const first = useRef(true), sending = useRef(false), draftShift = useRef<typeof s | undefined>(undefined)
  useLayoutEffect(() => { if (first.current) first.current = false; else stageRef.current?.refresh() }, [kind])
  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (sending.current || parseRoute(location.hash, s).page !== 'book') return
    setTried(true)
    const bad = Object.keys(checkDraft(draft))[0]; if (bad) { document.getElementById(`f-${bad}`)?.focus(); return }
    sending.current = true
    setState(latest => {
      const result = book(latest, draft)
      if (result) return result.state
      sending.current = false
      const departed = open.some(f => f.city === city && latest.released.includes(f.id))
      if (departed) setFailure('That flight has left. Check the destination and try again.')
      else if (latest.loads.length >= MAX_LOADS) setFailure('This shift is full, so nothing was booked.')
      else setFailure('The remaining bookings are needed for other flights.')
      return latest
    }, saved => {
      sending.current = false
      if (parseRoute(location.hash, saved).page === 'book') go(`#/shipments/${saved.loads.at(-1)!.id}`)
    }, latest => {
      sending.current = false
      draftShift.current = latest
      setFailure('A new shift has started. Check the destination and try again.')
    }, draftShift.current)
  }
  const field = (id: 'tonnes' | 'from' | 'grower', label: string, value: string, set: (v: string) => void, extra = {}) => <div className="field"><label htmlFor={`f-${id}`}>{label}</label><input id={`f-${id}`} value={value} maxLength={40} autoComplete="off" aria-invalid={!!err[id]} aria-describedby={err[id] ? `e-${id}` : undefined} onChange={e => set(e.target.value)} {...extra} />{err[id] && <p className="err" id={`e-${id}`}>{err[id]}</p>}</div>
  return (
    <div className="grid g-book">
      <Tile tone="mango" area="show" label={nameOf(kind)} under={<h1 className="city" style={{ '--len': 'Book a load'.length } as React.CSSProperties}>Book a load</h1>}>
        <a className="backlink" href="#/shipments"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5 7.5 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg><span>Shipments</span></a>
        <div className="big3d" data-good={kind} data-key={`book-${kind}`} key={kind}><Thumb kind={kind} /></div>
        <p className="keep">Keep at {GOODS[kind].min} to {GOODS[kind].max} °C</p>
      </Tile>
      <Tile tone="paper" area="form" label="Booking form">
        {open.length ? <form onChangeCapture={() => { draftShift.current ??= s }} onSubmit={send} noValidate>
          <fieldset className="pick"><legend>Goods</legend>{KINDS.map(k => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><span><Thumb kind={k} />{nameOf(k)}</span></label>)}</fieldset>
          <div className="two">{field('tonnes', 'Weight in tonnes', tonnes, setTonnes, { inputMode: 'decimal' })}<div className="field"><label htmlFor="f-city">To</label><select id="f-city" value={city} onChange={e => setCity(e.target.value)}>{open.map(f => <option key={f.id}>{f.city}</option>)}</select></div></div>
          <div className="two">{field('from', 'From', from, setFrom)}{field('grower', 'Grower', grower, setGrower)}</div>
          <button className="btn loud" onClick={e => { if (e.detail > 1) e.preventDefault() }}><span>Book load</span></button>{failure && <p className="err" role="alert">{failure}</p>}
        </form> : <div className="empty"><h2>Every flight has left</h2><a className="btn dark" href="#/loading"><span>Open loading</span></a></div>}
      </Tile>
    </div>
  )
}
