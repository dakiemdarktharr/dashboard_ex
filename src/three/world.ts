import * as THREE from 'three'
import { feature } from 'topojson-client'
import land from 'world-atlas/land-110m.json'
import { FLIGHTS, HUB, type Flight } from '../domain.ts'
import { ball, join, painted, part } from './kit.ts'
import { miniPlane } from './plane.ts'

// The map shows only the part of the world Mayfly serves.
const W = -22, E = 164, S = -44, N = 70, K = 0.93
export const MAP_W = (E - W) * K, MAP_H = N - S
const px = (lon: number) => (lon - (W + E) / 2) * K, py = (lat: number) => lat - (S + N) / 2
const TOP = 2.6

type P = [number, number]
/** Cuts a ring to the map's edges, one side at a time. */
function clip(ring: P[]) {
  const sides: [(p: P) => boolean, (a: P, b: P) => P][] = [
    [p => p[0] >= W, (a, b) => [W, a[1] + ((b[1] - a[1]) * (W - a[0])) / (b[0] - a[0])]], [p => p[0] <= E, (a, b) => [E, a[1] + ((b[1] - a[1]) * (E - a[0])) / (b[0] - a[0])]],
    [p => p[1] >= S, (a, b) => [a[0] + ((b[0] - a[0]) * (S - a[1])) / (b[1] - a[1]), S]], [p => p[1] <= N, (a, b) => [a[0] + ((b[0] - a[0]) * (N - a[1])) / (b[1] - a[1]), N]]]
  let out = ring
  for (const [inside, cross] of sides) { const src = out; out = []; for (let i = 0; i < src.length; i++) { const a = src[i], b = src[(i + 1) % src.length]; if (inside(a)) { out.push(a); if (!inside(b)) out.push(cross(a, b)) } else if (inside(b)) out.push(cross(a, b)) } }
  return out
}

export function flightPath(f: Flight, detour: boolean) {
  const a = new THREE.Vector2(px(HUB.lon), py(HUB.lat)), b = new THREE.Vector2(px(f.lon), py(f.lat)), d = b.clone().sub(a), len = d.length()
  const side = new THREE.Vector2(-d.y, d.x).normalize(), lift = f.lat > HUB.lat ? 0.12 : 0.05
  let bow = (side.y > 0 ? 1 : -1) * lift * len
  if (f.storm && detour) bow = (side.y > 0 ? -1 : 1) * 0.42 * len
  const c = a.clone().add(b).multiplyScalar(0.5).addScaledVector(side, bow * 2), high = 6 + len * 0.17
  return (t: number, out = new THREE.Vector3()) => out.set((1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y, TOP + 1 + high * 4 * t * (1 - t))
}
export const cityPoint = (c: { lon: number; lat: number }) => new THREE.Vector3(px(c.lon), py(c.lat), TOP + 0.6)

const SEG = 96
export function buildWorld() {
  const group = new THREE.Group(), geo: THREE.BufferGeometry[] = []
  const fc = feature(land as never, (land as never as { objects: { land: never } }).objects.land) as unknown as { features?: { geometry: { type: string; coordinates: P[][][] } }[]; geometry?: { type: string; coordinates: P[][][] } }
  const polys = (fc.features ?? [{ geometry: fc.geometry! }]).flatMap(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates as unknown as P[][]] : f.geometry.coordinates))
  for (const poly of polys) {
    const far = poly[0].map(p => p[0]), wraps = Math.max(...far) - Math.min(...far) > 300 // Siberia crosses the date line
    const ring = clip(poly[0].slice(0, -1).map(p => (wraps && p[0] < -30 ? [p[0] + 360, p[1]] : p) as P)); if (ring.length < 3) continue
    const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]); if (Math.max(...ys) - Math.min(...ys) < 4 && Math.max(...xs) - Math.min(...xs) > 60) continue
    if (Math.max(...xs) - Math.min(...xs) < 1.2 && Math.max(...ys) - Math.min(...ys) < 1.2) continue
    const s = new THREE.Shape(ring.map(p => new THREE.Vector2(px(p[0]), py(p[1]))))
    for (const h of poly.slice(1)) { const r = clip(h.slice(0, -1)); if (r.length > 2) s.holes.push(new THREE.Path(r.map(p => new THREE.Vector2(px(p[0]), py(p[1]))))) }
    geo.push(part(new THREE.ExtrudeGeometry(s, { depth: TOP, bevelEnabled: false }), (_p, n) => (n.z > 0.5 ? new THREE.Color('#f7e3df') : new THREE.Color('#ff8fab')), 0.7))
  }
  const mat = painted(), slab = new THREE.Mesh(join(geo), mat); slab.castShadow = slab.receiveShadow = true; group.add(slab)

  const quiet = new THREE.MeshStandardMaterial({ color: '#7fb5a0', roughness: 0.6 }), loud = new THREE.MeshStandardMaterial({ color: '#ff5c8a', roughness: 0.45 }), dot = new THREE.SphereGeometry(1, 20, 14)
  const hub = new THREE.Mesh(dot, new THREE.MeshStandardMaterial({ color: '#2b0f1a', roughness: 0.4 })); hub.scale.set(2.1, 2.1, 1.3); hub.position.copy(cityPoint(HUB)); hub.castShadow = true; group.add(hub)
  const mini = miniPlane('#ff5c8a')
  const lanes = FLIGHTS.map(f => {
    const route = new THREE.Mesh(new THREE.BufferGeometry(), quiet), flown = new THREE.Mesh(new THREE.BufferGeometry(), loud), plane = new THREE.Mesh(mini, mat), end = new THREE.Mesh(dot, loud)
    plane.castShadow = flown.castShadow = end.castShadow = true; plane.scale.setScalar(2); end.scale.set(1.35, 1.35, 1); end.position.copy(cityPoint(f)); group.add(route, flown, plane, end)
    return { flight: f, route, flown, plane, end, path: flightPath(f, false), key: '' }
  })
  const a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Matrix4(), u = new THREE.Vector3(), w = new THREE.Vector3()
  /** Draws every lane for one moment. `at` runs from 0 (on the ground at the hub) to 1 (landed). */
  function show(at: Record<string, number>, picked: string, detour: boolean) {
    for (const l of lanes) {
      const on = l.flight.id === picked, key = `${detour && !!l.flight.storm}${on}`
      if (l.key !== key) {
        l.key = key; l.path = flightPath(l.flight, detour); const pts = Array.from({ length: SEG + 1 }, (_, i) => l.path(i / SEG)), c = new THREE.CatmullRomCurve3(pts)
        l.route.geometry.dispose(); l.flown.geometry.dispose()
        l.route.geometry = new THREE.TubeGeometry(c, SEG, on ? 0.38 : 0.24, 6); l.flown.geometry = new THREE.TubeGeometry(c, SEG, on ? 0.72 : 0.4, 8)
        l.end.scale.setScalar(on ? 1.9 : 1.3); l.plane.scale.setScalar(on ? 2.7 : 1.7)
      }
      const t = THREE.MathUtils.clamp(at[l.flight.id] ?? 0, 0, 1)
      l.flown.geometry.setDrawRange(0, Math.round(t * SEG) * 8 * 6); l.flown.visible = t > 0.001
      l.plane.visible = t > 0.001 || on
      l.path(t, a); l.path(Math.min(1, t + 0.01), b); if (t > 0.99) { b.copy(a); l.path(0.98, a); u.copy(b).sub(a).normalize(); l.path(t, a) } else u.copy(b).sub(a).normalize()
      w.set(0, 0, 1).addScaledVector(u, -u.z).normalize(); m.makeBasis(u, new THREE.Vector3().crossVectors(w, u), w); l.plane.quaternion.setFromRotationMatrix(m); l.plane.position.copy(a).addScaledVector(w, 0.8)
    }
  }
  // a storm in the Bay of Bengal
  const puffs: THREE.BufferGeometry[] = [], spots: [number, number, number, number][] = [[0, 0, 0, 5], [5, 1.5, -0.6, 4], [-5, 1, -0.5, 4.2], [2.4, -3.6, -0.4, 3.7], [-2.8, -3.2, -0.8, 3.5], [1.5, 3.8, -0.5, 3.6], [-3, 4, -0.9, 3], [8.6, -0.4, -1.2, 2.6], [-8.6, -0.8, -1.2, 2.6]]
  for (const [x, y, z, r] of spots) puffs.push(part(ball(r, 24, 18), (_p, n) => new THREE.Color(n.z > 0.2 ? '#fffaf7' : '#d9b9c2'), 0.95, { at: [x, y, z], size: [1, 1, 0.75] }))
  const bolt = new THREE.Shape([[0, 0], [2.6, 0], [1.3, -2.6], [3, -2.6], [-0.9, -7.6], [0.3, -3.8], [-1.6, -3.8]].map(p => new THREE.Vector2(p[0], p[1])))
  puffs.push(part(new THREE.ExtrudeGeometry(bolt, { depth: 0.9, bevelEnabled: false }), '#ffd23c', 0.4, { at: [-0.4, -3.4, 2.4], size: 1.15 }))
  const storm = new THREE.Mesh(join(puffs), mat); storm.castShadow = true; storm.position.set(px(84), py(11.5), TOP + 13); storm.scale.setScalar(0.9); group.add(storm)
  return { group, lanes, show, storm }
}
