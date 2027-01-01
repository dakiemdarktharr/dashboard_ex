import { useSyncExternalStore } from 'react'
import { flightById, KINDS, NOW, parseState, startState, type Family, type Kind, type State } from './domain.ts'

const KEY = 'mayfly:shift:1'
const read = () => { try { return parseState(localStorage.getItem(KEY)) } catch { return null } }

export interface Ui { time: number; family: Family | null; night: number | null; age: number; /** the released flight whose plane is still flying off the page */ off: string | null }
let state: State = read() ?? startState()
let ui: Ui = { time: NOW, family: null, night: null, age: 0, off: null }
const listeners = new Set<() => void>(), tell = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

// Older saves have no generation. Bookings only append and only bays can change.
function sameShift(before: State, latest: State) {
  if (before.generation !== latest.generation) return false
  return before.loads.every((l, i) => {
    const x = latest.loads[i]
    return x?.id === l.id && x.flight === l.flight && x.kind === l.kind && x.tonnes === l.tonnes &&
      x.fresh === l.fresh && x.from === l.from && x.grower === l.grower
  })
}

// A storage event can still be in flight when another tab starts its edit.
// Read, apply the user's action and save under one origin-wide lock.
let memoryOnly = false
export async function setState(change: (s: State) => State, after?: (s: State) => void, onStale?: (s: State) => void, draftShift?: State) {
  // Flight and load numbers repeat. Capture the shift before waiting for the lock.
  const before = state
  let started = false
  const commit = () => {
    started = true
    const latest = memoryOnly ? state : read() ?? state
    // A draft may predate a shift change that this tab has already received.
    if (!sameShift(before, latest) || (draftShift && !sameShift(draftShift, latest))) {
      state = latest
      onStale?.(latest)
      tell()
      return
    }
    const next = change(latest)
    state = next
    if (next !== latest) {
      if (!memoryOnly) {
        try { localStorage.setItem(KEY, JSON.stringify(next)) }
        catch { memoryOnly = true } // Keep unsaved edits if storage is unavailable.
      }
      after?.(next)
    }
    tell()
  }
  try {
    if (!memoryOnly && navigator.locks) return await navigator.locks.request(KEY, commit)
  } catch (error) {
    // Only fall back if the browser denied the lock. Never replay an edit.
    if (started || !(error instanceof DOMException && error.name === 'SecurityError')) throw error
    memoryOnly = true
  }
  commit()
}
// An older notification must never roll this tab back to a stale snapshot.
addEventListener('storage', e => { if (e.key !== KEY || memoryOnly) return; const n = read(); if (n) { state = n; tell() } })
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
// Identical links can be separate history entries. Replacing a filter keeps the entry.
history.scrollRestoration = 'manual'
let visit = 0
function readStep() {
  if (!history.state?.mayflyEntry) history.replaceState({ ...history.state, mayflyEntry: `${performance.timeOrigin}-${++visit}` }, '')
  // Capture the outgoing height before a shorter list can clamp scrollY.
  return { hash: location.hash, entry: history.state.mayflyEntry as string, previousY: scrollY }
}
let step = readStep()
const followStep = () => { step = readStep(); tell() }
addEventListener('hashchange', followStep)
// Replacing a filter can give adjacent entries identical URLs, with no hashchange on Back.
addEventListener('popstate', () => { if (location.hash === step.hash && history.state?.mayflyEntry !== step.entry) followStep() })
export const useHash = () => useSyncExternalStore(subscribe, () => step)
export const go = (to: string) => { location.hash = to }
/** Changes the address without adding a step to Back. */
export const swap = (to: string) => { history.replaceState(history.state, '', to); step = readStep(); tell() }
