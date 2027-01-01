// The rules of the business. No browser code here, so the tests can run it directly.

export const KINDS = ['mango', 'tulip', 'tuna', 'strawberry', 'oyster', 'avocado', 'vaccine', 'pineapple'] as const
export type Kind = (typeof KINDS)[number]
export type Family = 'Fruit' | 'Fish' | 'Flowers' | 'Medicine'
export const FAMILIES: Family[] = ['Fruit', 'Fish', 'Flowers', 'Medicine']

export const GOODS: Record<Kind, { name: string; family: Family; min: number; max: number; life: number }> = {
  mango: { name: 'Mangoes', family: 'Fruit', min: 10, max: 13, life: 96 },
  tulip: { name: 'Tulips', family: 'Flowers', min: 1, max: 4, life: 72 },
  tuna: { name: 'Tuna', family: 'Fish', min: 0, max: 2, life: 60 },
  strawberry: { name: 'Strawberries', family: 'Fruit', min: 0, max: 3, life: 54 },
  oyster: { name: 'Oysters', family: 'Fish', min: 2, max: 6, life: 80 },
  avocado: { name: 'Avocados', family: 'Fruit', min: 5, max: 8, life: 120 },
  vaccine: { name: 'Vaccines', family: 'Medicine', min: 2, max: 8, life: 140 },
  pineapple: { name: 'Pineapples', family: 'Fruit', min: 7, max: 12, life: 110 },
}

/** Times are hours counted from midnight before tonight's shift, so 30 is six in the morning. */
export const NOW = 22
export const HUB = { city: 'Muscat', lon: 58.28, lat: 23.59 }
export const BAYS = 6
export const MAX_TONNES = 30
export const MAX_LOADS = 200
export const BALANCE_LIMIT = 0.5
export const STORM_DETOUR = 1.5

export interface Flight { id: string; city: string; lon: number; lat: number; leaves: number; tail: string; storm?: boolean }
export const FLIGHTS: Flight[] = [
  { id: 'MY204', city: 'Tokyo', lon: 139.78, lat: 35.55, leaves: 22.75, tail: 'Nymph' },
  { id: 'MY118', city: 'Singapore', lon: 103.99, lat: 1.36, leaves: 23.25, tail: 'Dun', storm: true },
  { id: 'MY031', city: 'London', lon: -0.45, lat: 51.47, leaves: 23.75, tail: 'Spinner' },
  { id: 'MY027', city: 'Amsterdam', lon: 4.76, lat: 52.31, leaves: 24.5, tail: 'Sedge' },
  { id: 'MY350', city: 'Nairobi', lon: 36.93, lat: -1.32, leaves: 25, tail: 'Olive' },
  { id: 'MY412', city: 'Sydney', lon: 151.18, lat: -33.95, leaves: 25.5, tail: 'Drake' },
]
export const CITIES = FLIGHTS.map(f => f.city)

export interface Load {
  id: string; kind: Kind; tonnes: number
  /** hours of freshness left at the start of the shift */
  fresh: number
  from: string; grower: string; flight: string
  /** 0 is the bay at the nose, null means waiting beside the plane */
  bay: number | null
}

const row = (id: number, kind: Kind, tonnes: number, fresh: number, from: string, grower: string, flight: string, bay: number | null): Load =>
  ({ id: `MF-${id}`, kind, tonnes, fresh, from, grower, flight, bay })

export const START_LOADS: Load[] = [
  row(2041, 'mango', 5.4, 41, 'Karachi', 'Sindhri Orchard Union', 'MY204', 1),
  row(2042, 'tuna', 6.1, 22, 'Malé', 'Outer Atoll Boats', 'MY204', 2),
  row(2043, 'vaccine', 1.8, 88, 'Pune', 'Koregaon Labs', 'MY204', 4),
  row(2044, 'tulip', 2.2, 19, 'Nairobi', 'Lake Rim Flowers', 'MY204', null),
  row(2045, 'oyster', 4.6, 27, 'Dibba', 'Dibba Bay Growers', 'MY204', null),
  row(2046, 'strawberry', 3.9, 14, 'Cairo', 'Delta Berry Farm', 'MY204', null),

  row(2051, 'strawberry', 4.2, 16, 'Cairo', 'Delta Berry Farm', 'MY118', 0),
  row(2052, 'avocado', 6.8, 70, 'Mombasa', 'Shimba Hills Farms', 'MY118', null),
  row(2053, 'tulip', 2.6, 8.4, 'Nairobi', 'Lake Rim Flowers', 'MY118', null),
  row(2054, 'vaccine', 1.4, 96, 'Pune', 'Koregaon Labs', 'MY118', 5),
  row(2055, 'pineapple', 7.2, 58, 'Accra', 'Aburi Pineapple Co-op', 'MY118', 3),

  row(2061, 'mango', 7.5, 46, 'Mumbai', 'Konkan Mango House', 'MY031', null),
  row(2062, 'mango', 6.9, 38, 'Karachi', 'Sindhri Orchard Union', 'MY031', 2),
  row(2063, 'tuna', 5.8, 24, 'Malé', 'Outer Atoll Boats', 'MY031', null),
  row(2064, 'pineapple', 6.3, 52, 'Colombo', 'Gampaha Fruit', 'MY031', 4),
  row(2065, 'avocado', 5.1, 61, 'Mombasa', 'Shimba Hills Farms', 'MY031', null),
  row(2066, 'vaccine', 1.2, 74, 'Pune', 'Koregaon Labs', 'MY031', null),

  row(2071, 'mango', 6.6, 49, 'Mumbai', 'Konkan Mango House', 'MY027', 0),
  row(2072, 'strawberry', 4.4, 17, 'Cairo', 'Delta Berry Farm', 'MY027', 1),
  row(2073, 'oyster', 3.7, 31, 'Dibba', 'Dibba Bay Growers', 'MY027', null),
  row(2074, 'tuna', 7.1, 28, 'Salalah', 'Dhofar Day Boats', 'MY027', null),
  row(2075, 'pineapple', 5.6, 60, 'Colombo', 'Gampaha Fruit', 'MY027', 3),

  row(2081, 'vaccine', 2.9, 110, 'Pune', 'Koregaon Labs', 'MY350', null),
  row(2082, 'tuna', 6.4, 21, 'Salalah', 'Dhofar Day Boats', 'MY350', null),
  row(2083, 'strawberry', 3.3, 20, 'Tabriz', 'Sahand Berries', 'MY350', null),
  row(2084, 'oyster', 4.1, 36, 'Dibba', 'Dibba Bay Growers', 'MY350', 2),

  row(2091, 'mango', 6.2, 57, 'Karachi', 'Sindhri Orchard Union', 'MY412', null),
  row(2092, 'tulip', 2.9, 33, 'Nairobi', 'Lake Rim Flowers', 'MY412', null),
  row(2093, 'avocado', 7.4, 82, 'Mombasa', 'Shimba Hills Farms', 'MY412', 2),
  row(2094, 'vaccine', 2.1, 90, 'Pune', 'Koregaon Labs', 'MY412', 3),
  row(2095, 'tuna', 5.5, 26, 'Malé', 'Outer Atoll Boats', 'MY412', null),
]

export interface State { loads: Load[]; released: string[]; detour: boolean; generation?: number }
export function startState(previous?: State): State {
  const s: State = { loads: START_LOADS.map(l => ({ ...l })), released: [], detour: false }
  if (previous) s.generation = ((previous.generation ?? 0) % Number.MAX_SAFE_INTEGER) + 1
  return s
}

const rad = (d: number) => (d * Math.PI) / 180
export function distanceKm(a: { lon: number; lat: number }, b: { lon: number; lat: number }) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}
export const hoursInAir = (f: Flight, detour: boolean) => distanceKm(HUB, f) / 860 + 0.5 + (f.storm && detour ? STORM_DETOUR : 0)
export const landsAt = (f: Flight, detour: boolean) => f.leaves + hoursInAir(f, detour)
export const flightById = (id: string) => FLIGHTS.find(f => f.id === id)

/** Hours of freshness left when the flight lands. */
export const leftOnLanding = (l: Load, detour: boolean) => {
  const f = flightById(l.flight)
  return f ? l.fresh - (landsAt(f, detour) - NOW) : l.fresh
}
/** Whole hours of freshness left once this share of it has passed, or null when nothing is left. A sum such as 8.4 - 7 is not exact, hence the tiny margin. */
export const leftAt = (l: Load, age: number) => { const h = l.fresh * (1 - age); return h > 0 ? Math.floor(h + Number.EPSILON * l.fresh) : null }
export type Verdict = 'Fresh' | 'Tight' | 'Spoils'
export const verdict = (hours: number): Verdict => (hours <= 0 ? 'Spoils' : hours < 6 ? 'Tight' : 'Fresh')

export const aboard = (loads: Load[], flight: string) => loads.filter(l => l.flight === flight && l.bay !== null).sort((a, b) => a.bay! - b.bay!)
export const waiting = (loads: Load[], flight: string) => loads.filter(l => l.flight === flight && l.bay === null)
export const tonnes = (loads: Load[]) => Math.round(loads.reduce((s, l) => s + l.tonnes, 0) * 10) / 10

/** Positive is nose-heavy, negative is tail-heavy, 0 is level. */
export function balance(on: Load[]) {
  // Loads are booked in tenths of a tonne. Keep both sums exact at the release limit.
  let total = 0, moment = 0
  for (const l of on) {
    const weight = l.tonnes * 10
    total += weight
    moment += weight * ((BAYS - 1) / 2 - l.bay!)
  }
  return total ? moment / total : 0
}
export type Problem = 'empty' | 'storm' | 'spoils' | 'heavy' | 'nose' | 'tail'
export function problems(s: State, flight: Flight): Problem[] {
  const on = aboard(s.loads, flight.id), out: Problem[] = []
  if (!on.length) return ['empty']
  if (flight.storm && !s.detour) out.push('storm')
  if (on.some(l => verdict(leftOnLanding(l, s.detour)) === 'Spoils')) out.push('spoils')
  if (tonnes(on) > MAX_TONNES) out.push('heavy')
  const b = balance(on)
  if (b > BALANCE_LIMIT) out.push('nose')
  if (b < -BALANCE_LIMIT) out.push('tail')
  return out
}

/** Puts the loads that will spoil soonest on first, then arranges them so the plane sits level. */
export function bestPlan(s: State, flight: Flight): Map<string, number | null> {
  const mine = s.loads.filter(l => l.flight === flight.id)
  const plan = new Map<string, number | null>(mine.map(l => [l.id, null]))
  const picked: Load[] = []
  for (const l of mine.filter(l => verdict(leftOnLanding(l, s.detour)) !== 'Spoils').sort((a, b) => a.fresh - b.fresh))
    if (picked.length < BAYS && tonnes([...picked, l]) <= MAX_TONNES) picked.push(l)
  let best: number[] = [], score = Infinity
  const walk = (used: number[]) => {
    if (used.length === picked.length) {
      const on = picked.map((l, i) => ({ ...l, bay: used[i] }))
      // Level first. Between equally level plans, move as little cargo as possible.
      const sc = Math.round(Math.abs(balance(on)) * 20) * 10 + picked.filter((l, i) => l.bay !== used[i]).length
      if (sc < score) { score = sc; best = used }
      return
    }
    for (let b = 0; b < BAYS; b++) if (!used.includes(b)) walk([...used, b])
  }
  walk([])
  picked.forEach((l, i) => plan.set(l.id, best[i]))
  return plan
}

/** Moves one load to a bay, swapping with whatever is there. null takes it off the plane. */
export function moveLoad(s: State, id: string, bay: number | null): State {
  const l = s.loads.find(x => x.id === id)
  if (!l || s.released.includes(l.flight) || l.bay === bay || (bay !== null && !(Number.isInteger(bay) && bay >= 0 && bay < BAYS))) return s
  return { ...s, loads: s.loads.map(x => (x.id === id ? { ...x, bay } : bay !== null && x.flight === l.flight && x.bay === bay ? { ...x, bay: l.bay } : x)) }
}
/** The free bay that leaves the plane most level. */
export function freeBay(s: State, l: Load): number | null {
  const on = aboard(s.loads, l.flight)
  let best: number | null = null, score = Infinity
  for (let b = 0; b < BAYS; b++) {
    if (on.some(o => o.bay === b)) continue
    const sc = Math.abs(balance([...on, { ...l, bay: b }]))
    if (sc < score) { score = sc; best = b }
  }
  return best
}

export interface Draft { kind: Kind; tonnes: number; from: string; grower: string; city: string }
export function checkDraft(d: Draft): Partial<Record<'tonnes' | 'from' | 'grower', string>> {
  const e: Partial<Record<'tonnes' | 'from' | 'grower', string>> = {}
  if (!Number.isFinite(d.tonnes) || d.tonnes < 0.1 || d.tonnes > 10) e.tonnes = 'Enter a weight from 0.1 to 10 tonnes.'
  if (!cleanText(d.from)) e.from = 'Enter the city it comes from.'
  if (!cleanText(d.grower)) e.grower = 'Enter who is sending it.'
  return e
}
export const cleanText = (s: string) => s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40).trim()

// One unspoiled load in a middle bay is enough to release a flight.
// Leave one booking slot per missing flight, including the compulsory detour.
function canFinish(loads: Load[]) {
  const room = MAX_LOADS - loads.length
  if (room >= FLIGHTS.length) return true
  const covered = new Set(loads.filter(l => verdict(leftOnLanding(l, true)) !== 'Spoils').map(l => l.flight))
  return room >= FLIGHTS.length - covered.size
}

export function book(s: State, d: Draft): { state: State; id: string } | null {
  const f = FLIGHTS.find(x => x.city === d.city)
  if (!f || s.released.includes(f.id) || Object.keys(checkDraft(d)).length || s.loads.length >= MAX_LOADS) return null
  const used = new Set(s.loads.map(l => Number(l.id.slice(3))))
  let next = Math.max(2100, ...used) + 1
  if (next > 99999) { next = 2101; while (used.has(next)) next++ }
  const id = `MF-${next}`
  const load: Load = { id, kind: d.kind, tonnes: Math.round(d.tonnes * 10) / 10, fresh: Math.round(GOODS[d.kind].life * 0.6), from: cleanText(d.from), grower: cleanText(d.grower), flight: f.id, bay: null }
  const loads = [...s.loads, load]
  return canFinish(loads) ? { state: { ...s, loads }, id } : null
}

/** Saved data is untrusted: anything malformed is rejected and the shift starts fresh. */
export function parseState(raw: string | null): State | null {
  if (!raw) return null
  try {
    const d = JSON.parse(raw)
    if (!d || !Array.isArray(d.loads) || !Array.isArray(d.released) || typeof d.detour !== 'boolean' || !d.loads.length || d.loads.length > MAX_LOADS) return null
    const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v === cleanText(v)
    const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && v >= lo && v <= hi
    const ids = new Set<string>(), spots = new Set<string>()
    const loads: Load[] = d.loads.map((l: Load) => {
      const ok = l && typeof l.id === 'string' && /^MF-\d{4,5}$/.test(l.id) && !ids.has(l.id) && KINDS.includes(l.kind) && num(l.tonnes, 0.1, 10) && Number.isInteger(l.tonnes * 10) && num(l.fresh, 0, 400) && text(l.from) && text(l.grower) && !!flightById(l.flight)
        && (l.bay === null || (Number.isInteger(l.bay) && num(l.bay, 0, BAYS - 1) && !spots.has(l.flight + l.bay)))
      if (!ok) throw 0
      ids.add(l.id); if (l.bay !== null) spots.add(l.flight + l.bay)
      return { id: l.id, kind: l.kind, tonnes: l.tonnes, fresh: l.fresh, from: l.from, grower: l.grower, flight: l.flight, bay: l.bay }
    })
    const departed = FLIGHTS.filter(f => d.released.includes(f.id))
    if (departed.length !== d.released.length) return null // unknown or repeated flight
    const state: State = { loads, released: departed.map(f => f.id), detour: d.detour }
    if (d.generation !== undefined) {
      if (!Number.isSafeInteger(d.generation) || d.generation < 1) return null
      state.generation = d.generation
    }
    return !canFinish(loads) || departed.some(f => problems(state, f).length) ? null : state
  } catch { return null }
}

const seeded = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
export interface Night { label: string; day: string; tonnes: Record<Family, number>; total: number; spoiled: number; onTime: number }
export const NIGHTS: Night[] = Array.from({ length: 14 }, (_, i) => {
  const weekend = i % 7 >= 5 ? 0.72 : 1, r = (k: number) => seeded(i * 9 + k)
  const t: Record<Family, number> = {
    Fruit: Math.round((62 + r(1) * 34) * weekend), Fish: Math.round((28 + r(2) * 18) * weekend),
    Flowers: Math.round((14 + r(3) * 14 + (i > 9 ? 12 : 0)) * weekend), Medicine: Math.round(6 + r(4) * 8),
  }
  return {
    label: `${i + 1} March`, day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i % 7], tonnes: t, total: FAMILIES.reduce((s, f) => s + t[f], 0),
    spoiled: Math.round((0.4 + r(5) * 2.6 + (i === 4 ? 4 : 0)) * 10) / 10, onTime: i === 4 ? 3 : r(6) > 0.6 ? 5 : 6,
  }
})

/** Spreadsheets run cells that start with = + - or @, so those are defused. */
const cell = (v: string | number) => { const s = String(v); return `"${(/^[=+\-@\t]/.test(s) && typeof v === 'string' ? `'${s}` : s).replace(/"/g, '""')}"` }
export const toCsv = (rows: (string | number)[][]) => rows.map(r => r.map(cell).join(',')).join('\r\n')

export const clock = (h: number) => { const m = Math.round(h * 60), d = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}` }
export const hrs = (h: number) => `${Math.abs(Math.round(h))} h`
export const flightNo = (id: string) => `${id.slice(0, 2)} ${id.slice(2)}`
