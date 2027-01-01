import test from 'node:test'
import assert from 'node:assert/strict'
import * as d from './domain.ts'

const apply = (s: d.State, f: d.Flight) => { const p = d.bestPlan(s, f); return { ...s, loads: s.loads.map(l => (p.has(l.id) ? { ...l, bay: p.get(l.id)! } : l)) } }

test('every flight can be made ready to release with one press, once the storm is avoided', () => {
  for (const f of d.FLIGHTS) {
    const s = apply({ ...d.startState(), detour: true }, f)
    assert.deepEqual(d.problems(s, f), [], f.city)
    assert.ok(d.tonnes(d.aboard(s.loads, f.id)) <= d.MAX_TONNES)
  }
})
test('saved weights must be whole tenths even when the total rounds to the limit', () => {
  const s = d.startState(), f = d.FLIGHTS[0], load = s.loads.find(l => l.id === 'MF-2044')!
  load.tonnes = 8.2
  const full = apply(d.parseState(JSON.stringify(s))!, f)
  assert.equal(d.tonnes(d.aboard(full.loads, f.id)), 30)
  assert.deepEqual(d.problems(full, f), [])
  load.tonnes = 8.21
  assert.ok(d.parseState(JSON.stringify(s)) === null)
})
test('a saved departure must satisfy the same checks as a live release', () => {
  const f = d.flightById('MY118')!
  const s = apply({ ...d.startState(), detour: true }, f)
  assert.deepEqual(d.problems(s, f), [])
  const sent = { ...s, released: [f.id] }
  assert.deepEqual(d.parseState(JSON.stringify(sent)), sent)
  const damaged = { ...sent, detour: false }
  assert.deepEqual(d.problems(damaged, f), ['storm'])
  assert.ok(d.parseState(JSON.stringify(damaged)) === null)
  const pending = { ...damaged, released: [] }
  assert.deepEqual(d.parseState(JSON.stringify(pending)), pending)
})
test('saved departures must contain only distinct, known flight IDs', () => {
  const s = d.book(d.startState(), { kind: 'mango', tonnes: 1, from: 'Fake', grower: 'Demo', city: 'Tokyo' })!.state
  const read = (released: unknown[]) => d.parseState(JSON.stringify({ ...s, released }))
  assert.deepEqual(read(['MY350']), { ...s, released: ['MY350'] })
  for (const bad of [[1], ['MY999'], ['MY350', false], ['MY350', 'MY350'], [['MY350']], [null]]) {
    assert.ok(read(bad) === null, JSON.stringify(bad))
  }
})
test('no flight starts ready, so there is always something to do', () => {
  for (const f of d.FLIGHTS) assert.ok(d.problems(d.startState(), f).length || d.waiting(d.startState().loads, f.id).length, f.city)
})
test('the detour costs the tulips to Singapore', () => {
  const l = d.START_LOADS.find(x => x.id === 'MF-2053')!
  assert.ok(d.leftOnLanding(l, false) >= 0); assert.ok(d.leftOnLanding(l, true) < 0)
})
test('hours left are whole, and at landing they are the hours the rest of the site shows', () => {
  for (const l of d.START_LOADS) {
    for (let h = 0; h <= l.fresh * 1.25; h++) { const n = d.hoursLeftAfter(l, h); assert.equal(n, h < l.fresh ? Math.floor((Math.round(l.fresh * 10) - h * 10) / 10) : null, `${l.id} after ${h} h`) }
    for (const detour of [false, true]) { const end = d.leftOnLanding(l, detour), f = d.flightById(l.flight)!; assert.equal(d.hoursLeftAfter(l, d.landsAt(f, detour) - d.NOW), end <= 0 ? null : Math.floor(end), l.id) }
  }
})
test('whole hours at landing never round a fraction up to the next hour', () => {
  const duration = d.landsAt(d.FLIGHTS[0], false) - d.NOW
  for (const fresh of [11.293934734492593, 11.293934734492595, 11.293934734492597]) {
    const l = { ...d.START_LOADS[0], fresh }
    assert.equal(d.hoursLeftAfter(l, duration), Math.floor(d.leftOnLanding(l, false)))
  }
})
test('moving into a full bay swaps, and released flights are locked', () => {
  let s = d.moveLoad(d.startState(), 'MF-2041', 2)
  assert.equal(s.loads.find(l => l.id === 'MF-2041')!.bay, 2); assert.equal(s.loads.find(l => l.id === 'MF-2042')!.bay, 1)
  s = { ...s, released: ['MY204'] }
  assert.equal(d.moveLoad(s, 'MF-2041', 0), s); assert.equal(d.moveLoad(d.startState(), 'MF-2041', 9).loads[0].bay, 1)
})
test('balance reads nose-heavy and tail-heavy the right way round', () => {
  const l = d.START_LOADS[0]
  assert.ok(d.balance([{ ...l, bay: 0 }]) > 0); assert.ok(d.balance([{ ...l, bay: 5 }]) < 0); assert.equal(d.balance([]), 0)
})
test('saved state survives a round trip and damaged state is refused', () => {
  const s = d.startState(); assert.deepEqual(d.parseState(JSON.stringify(s)), s)
  const bad = (f: (x: any) => void) => { const x = JSON.parse(JSON.stringify(s)); f(x); return d.parseState(JSON.stringify(x)) }
  assert.equal(bad(x => { x.loads[0].bay = 2 }), null)
  assert.equal(bad(x => { x.loads[0].kind = 'constructor' }), null)
  assert.equal(bad(x => { x.loads[0].grower = '<img src=x>' }), null)
  assert.equal(bad(x => { x.loads = {} }), null); assert.equal(d.parseState('{'), null)
})
test('a plane exactly at the balance limit can leave in either direction', () => {
  const s = d.moveLoad(d.startState(), 'MF-2043', 5), f = d.FLIGHTS[0]
  for (const direction of [1, -1]) {
    const loads = d.aboard(s.loads, f.id).map(l => ({ ...l, bay: direction === 1 ? l.bay! : d.BAYS - 1 - l.bay! }))
    assert.equal(d.balance(loads), direction * d.BALANCE_LIMIT)
    assert.deepEqual(d.problems({ ...s, loads }, f), [])
    loads[0].tonnes += 0.1
    assert.deepEqual(d.problems({ ...s, loads }, f), [direction === 1 ? 'nose' : 'tail'])
  }
})
test('a saved load ID must be a string, even if an array converts to a valid ID', () => {
  const s = d.startState()
  assert.equal(d.parseState(JSON.stringify({ ...s, loads: [{ ...s.loads[0], id: ['MF-2041'] }] })), null)
})
test('booking after the last five-digit ID still leaves a readable shift', () => {
  const s = d.startState()
  s.loads[0].id = 'MF-99999'
  s.loads[1].id = 'MF-2101'
  const saved = d.parseState(JSON.stringify(s))!
  const r = d.book(saved, { kind: 'mango', tonnes: 1, from: 'Goa', grower: 'Farm', city: 'Tokyo' })!
  assert.ok(d.parseState(JSON.stringify(r.state)), r.id)
})
test('the shift generation survives reloads without invalidating older saves', () => {
  const s = d.startState()
  assert.deepEqual(d.parseState(JSON.stringify(s)), s)
  const next = d.startState(s)
  assert.equal(next.generation, 1)
  assert.equal(d.startState(next).generation, 2)
  assert.deepEqual(d.parseState(JSON.stringify(next)), next)
  for (const generation of [0, 1.5, '1', [], null]) assert.ok(d.parseState(JSON.stringify({ ...s, generation })) === null)
})
test('a restored shift needs room to book for every flight without usable freight', () => {
  const loads = Array.from({ length: 200 }, (_, i) => ({ ...d.START_LOADS[0], id: `MF-${2101 + i}`, bay: null }))
  const read = (count: number) => d.parseState(JSON.stringify({ loads: loads.slice(0, count), released: [], detour: false }))
  assert.ok(read(200) === null)
  assert.ok(read(196) === null)
  // These tulips would reach Singapore only by flying straight through the storm.
  loads[0] = { ...loads[0], flight: 'MY118', fresh: 8.4 }
  assert.ok(read(196) === null)
  const draft = { kind: 'mango' as const, tonnes: 3, from: 'Goa', grower: 'Farm' }
  let s = read(195)!
  assert.ok(s)
  for (const f of d.FLIGHTS.slice(1)) {
    s = d.book(s, { ...draft, city: f.city })!.state
    assert.deepEqual(d.parseState(JSON.stringify(s)), s)
  }
  assert.equal(s.loads.length, 200)
  for (const f of d.FLIGHTS) assert.deepEqual(d.problems(apply({ ...s, detour: true }, f), f), [])
})
test('a booking cannot use the last slot needed to finish a restored shift', () => {
  const loads = Array.from({ length: 195 }, (_, i) => ({ ...d.START_LOADS[0], id: `MF-${2101 + i}`, bay: null }))
  const s = d.parseState(JSON.stringify({ loads, released: [], detour: false }))!
  assert.ok(d.book(s, { kind: 'tuna', tonnes: 3, from: 'Goa', grower: 'Farm', city: 'Tokyo' }) === null)
})
test('freshness expires at landing even if the plane arrives exactly on the deadline', () => {
  const f = d.FLIGHTS[0], duration = d.landsAt(f, false) - d.NOW
  for (const delta of [1e-7, 0, -0.001, 0.001, 0.9999999]) {
    const l = { ...d.START_LOADS[0], fresh: duration + delta, bay: 2 }
    const s = { loads: [l], released: [], detour: false }
    const spoiled = delta <= 0
    assert.equal(d.hoursLeftAfter(l, duration), spoiled ? null : 0)
    assert.equal(d.verdict(d.leftOnLanding(l, false)), spoiled ? 'Spoils' : 'Tight')
    assert.deepEqual(d.problems(s, f), spoiled ? ['spoils'] : [])
    assert.equal(d.bestPlan(s, f).get(l.id) === null, spoiled)
    assert.equal(d.parseState(JSON.stringify({ ...s, released: [f.id] })) === null, spoiled)
  }
})
test('booking checks its input', () => {
  const draft = { kind: 'mango' as const, tonnes: 3.25, from: 'Goa', grower: '<b>Farm</b>', city: 'Tokyo' }
  const r = d.book(d.startState(), draft)!
  assert.equal(r.state.loads.at(-1)!.grower, 'bFarm/b'); assert.ok(d.parseState(JSON.stringify(r.state)))
  assert.equal(d.book(d.startState(), { ...draft, tonnes: 40 }), null)
  assert.equal(d.book({ ...d.startState(), released: ['MY204'] }, draft), null)
})
test('whatever can be booked can be read back, so one odd name never costs the whole shift', () => {
  const draft = { kind: 'mango' as const, tonnes: 3, from: 'Goa', grower: 'Farm', city: 'Tokyo' }
  for (const empty of ['<>', ' < > ', '\t']) {
    assert.ok(d.checkDraft({ ...draft, from: empty }).from); assert.ok(d.checkDraft({ ...draft, grower: empty }).grower)
    assert.equal(d.book(d.startState(), { ...draft, from: empty }), null); assert.equal(d.book(d.startState(), { ...draft, grower: empty }), null)
  }
  const r = d.book(d.startState(), { ...draft, grower: `${'a'.repeat(39)} and sons` })!
  assert.deepEqual(d.parseState(JSON.stringify(r.state)), r.state)
})
test('exports cannot run formulas', () => assert.equal(d.toCsv([['=1+1', -2, 'a"b']]), `"'=1+1","-2","a""b"`))
