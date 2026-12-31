import { useSyncExternalStore } from 'react'
import { flightById, KINDS, NOW, parseState, startState, type Family, type Kind, type State } from './domain.ts'

const KEY = 'mayfly:shift:1'
const read = () => { try { return parseState(localStorage.getItem(KEY)) } catch { return null } }

export interface Ui { time: number; family: Family | null; night: number | null; age: number; /** the released flight whose plane is still flying off the page */ off: string | null }
let state: State = read() ?? startState()
let ui: Ui = { time: NOW, family: null, night: null, age: 0, off: null }
const listeners = new Set<() => void>(), tell = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export function setState(next: State | ((s: State) => State)) {
  const n = typeof next === 'function' ? next(state) : next
  if (n === state) return
  state = n; try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private windows may refuse; the shift still works until it is closed */ } tell()
}
// The same shift may be open in two tabs. The other tab's change is taken over, so that saving here does not undo it.
addEventListener('storage', e => { if (e.key !== KEY) return; const n = parseState(e.newValue); if (n) { state = n; tell() } })
export const setUi = (p: Partial<Ui>) => { ui = { ...ui, ...p }; tell() }
export const getState = () => state
export const useShift = () => useSyncExternalStore(subscribe, () => state)
export const useUi = () => useSyncExternalStore(subscribe, () => ui)

// Addresses live in the hash, so the site also works as one file opened from disk.
export type Route =
  | { page: 'loading'; flight: string } | { page: 'map'; flight: string }
  | { page: 'shipments'; kind: Kind | null; q: string; sort: string } | { page: 'shipment'; id: string } | { page: 'book' } | { page: 'reports' }
export function parseRoute(hash: string, s: State): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?'), [a, b] = path.split('/'), q = new URLSearchParams(query)
  const next = s.loads.length ? ['MY204', 'MY118', 'MY031', 'MY027', 'MY350', 'MY412'].find(f => !s.released.includes(f)) ?? 'MY204' : 'MY204'
  if (a === 'map') return { page: 'map', flight: flightById(b)?.id ?? next }
  if (a === 'shipments' && b === 'new') return { page: 'book' }
  if (a === 'shipments' && s.loads.some(l => l.id === b)) return { page: 'shipment', id: b }
  if (a === 'shipments') { const k = q.get('goods') as Kind; return { page: 'shipments', kind: KINDS.includes(k) ? k : null, q: (q.get('q') ?? '').slice(0, 40), sort: q.get('sort') ?? 'left' } }
  if (a === 'reports') return { page: 'reports' }
  return { page: 'loading', flight: flightById(b)?.id ?? next }
}
let hash = location.hash
addEventListener('hashchange', () => { hash = location.hash; tell() })
export const useHash = () => useSyncExternalStore(subscribe, () => hash)
export const go = (to: string) => { location.hash = to }
/** Changes the address without adding a step to Back. */
export const swap = (to: string) => { history.replaceState(history.state, '', to); hash = to; tell() }
