import * as THREE from 'three'
import { BAYS } from '../domain.ts'
import { ball, bendGeo, box, col, join, painted, part, tube, weldNormals, type Paint } from './kit.ts'

// One unit is one cargo bay, roughly. x points at the nose, y is up, and the wheels stand on y = 0.
export const R = 1.3, CY = 1.92, X0 = -2.95, X1 = 3.2, DECK = CY - 0.56, PITCH = (X1 - X0) / BAYS, TAIL = -5.25, TIP = 4.75
export const LENGTH = TIP - TAIL
export const bayX = (i: number) => X1 - (i + 0.5) * PITCH

const WHITE = '#fffaf7', LEAF = '#0b5d45', INK = '#2b0f1a', PINK = '#ff5c8a', BLUSH = '#ffc4d1', METAL = '#cfd3d6'
const rAt = (x: number) => (x < X0 ? R * (1 - 0.86 * Math.pow((X0 - x) / (X0 - TAIL), 1.75)) : x > X1 ? R * Math.pow(Math.max(0, 1 - Math.pow((x - X1) / (TIP - X1), 2.1)), 0.56) : R)
const yAt = (x: number) => (x < X0 ? CY + 0.62 * Math.pow((X0 - x) / (X0 - TAIL), 1.7) : x > X1 ? CY - 0.24 * Math.pow((x - X1) / (TIP - X1), 1.8) : CY)

/** A piece of hull between two stations and two angles. 0 faces the viewer, a quarter turn is up. */
function skin(x0: number, x1: number, a0: number, a1: number, k: number, flip: boolean, nx: number, na: number) {
  const g = new THREE.PlaneGeometry(1, 1, nx, na)
  bendGeo(g, p => { const x = THREE.MathUtils.lerp(x0, x1, p.x + 0.5), a = THREE.MathUtils.lerp(a0, a1, p.y + 0.5), r = rAt(x) * k; p.set(x, yAt(x) + Math.sin(a) * r, Math.cos(a) * r) })
  // PlaneGeometry faces +z, which is outwards here
  if (flip) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t) } g.computeVertexNormals() }
  return g
}
const rim = (x: number, a0: number, a1: number, r: number, thick: number, paint: string, seg = 64) => {
  const g = new THREE.TorusGeometry(r, thick, 10, seg, a1 - a0); g.rotateZ(a0); g.rotateY(-Math.PI / 2)
  return part(g, paint, 0.4, { at: [x, CY, 0] })
}
/** Colours follow the hull's own rows, so the stripe stays crisp along the taper. */
const livery: Paint = p => { const d = THREE.MathUtils.radToDeg(Math.atan2(p.y - yAt(p.x), Math.abs(p.z))); return d < -41.25 ? col(LEAF) : d < -37.5 ? col(PINK) : col(WHITE) }
const TAU = Math.PI * 2, OPEN0 = THREE.MathUtils.degToRad(82.5), OPEN1 = THREE.MathUtils.degToRad(337.5)

/** A wing or tailplane: an aerofoil that tapers and sweeps from root to tip, along +z. */
function aerofoil(o: { span: number; root: number; tip: number; sweep: number; rise: number; thick: number }) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 40, 24)
  return weldNormals(bendGeo(g, p => {
    const t = p.y + 0.5, c = THREE.MathUtils.lerp(o.root, o.tip, t) * (t > 0.94 ? 1 - (t - 0.94) * 5 : 1), th = THREE.MathUtils.lerp(o.thick, o.thick * 0.35, t)
    const x = p.x, y = p.z; p.set((x * 0.5 + (x > 0 ? 0 : x * 0.12)) * c - o.sweep * t, y * th * (x > -0.2 ? 1 : 1 + (x + 0.2) * 1.15) + o.rise * t * t, t * o.span)
  }))
}
const mirror = (g: THREE.BufferGeometry) => { const m = g.clone(); m.scale(1, 1, -1); if (m.index) { const ix = m.index; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t) } } return m }

/** The Mayfly mark: two raised wings, a curved body and long tails. Drawn in a 0 to 100 box. */
export const MARK = ['M52 56C42 40 40 18 58 4c12 14 10 36 0 52Z', 'M46 56C30 48 18 32 22 14c16 6 26 24 28 42Z', 'M84 50c-14 2-28 6-40 14C30 73 18 84 6 96c16-8 30-18 42-24 14-7 28-10 38-14 6-3 4-9-2-8Z']
export function markShapes() {
  const s = (d: number[][]) => { const sh = new THREE.Shape(); sh.moveTo(d[0][0], d[0][1]); for (let i = 1; i < d.length; i++) sh.bezierCurveTo(d[i][0], d[i][1], d[i][2], d[i][3], d[i][4], d[i][5]); return sh }
  return [s([[52, 56], [42, 40, 40, 18, 58, 4], [70, 18, 68, 40, 58, 56]]), s([[46, 56], [30, 48, 18, 32, 22, 14], [38, 20, 48, 38, 50, 56]]), s([[84, 50], [70, 52, 56, 56, 44, 64], [30, 73, 18, 84, 6, 96], [22, 88, 36, 78, 48, 72], [62, 65, 76, 62, 86, 58], [92, 55, 90, 49, 84, 50]])]
}

export function buildPlane() {
  const group = new THREE.Group(), mat = painted(), hull: THREE.BufferGeometry[] = []
  mat.side = THREE.FrontSide
  // tail, then the opened middle
  hull.push(part(weldNormals(skin(TAIL, X0, 0, TAU, 1, false, 40, 96)), livery, 0.32, {}, 0, true))
  hull.push(part(skin(X0, X1, OPEN0, OPEN1, 1, false, 40, 68), livery, 0.32, {}, 0, true))
  hull.push(part(skin(X0, X1, OPEN0, OPEN1, 0.945, true, 40, 70), BLUSH, 0.7))
  const wall = new THREE.CircleGeometry(R * 0.96, 64); wall.rotateY(Math.PI / 2); hull.push(part(wall, '#ff9ab2', 0.7, { at: [X0 + 0.01, CY, 0] }))
  // cut edges, so the hull has thickness
  for (const a of [OPEN0, OPEN1]) hull.push(part(box(X1 - X0, 0.085, 0.05), LEAF, 0.4, { at: [(X0 + X1) / 2, CY + Math.sin(a) * R * 0.973, Math.cos(a) * R * 0.973], turn: [-a + Math.PI / 2, 0, 0] }))
  hull.push(rim(X0, 0, TAU, R * 0.975, 0.045, LEAF, 96), rim(X1, 0, TAU, R * 0.975, 0.05, LEAF, 96))
  for (let i = 1; i < BAYS; i++) hull.push(rim(X0 + i * PITCH, OPEN0 + 0.04, OPEN1 - 0.55, R * 0.93, 0.028, '#ff9ab2'))
  // cargo deck, rollers and a plate for each bay
  hull.push(part(box(X1 - X0 + 0.12, 0.09, 2.2), INK, 0.6, { at: [(X0 + X1) / 2 + 0.03, DECK - 0.05, 0] }))
  for (const z of [-0.62, -0.3, 0.3, 0.62]) for (let x = X0 + 0.1; x < X1; x += 0.17) hull.push(part(tube(0.03, 0.03, 0.2, 8), METAL, 0.3, { at: [x, DECK, z], turn: [Math.PI / 2, 0, 0] }, 0.6))
  for (let i = 0; i < BAYS; i++) hull.push(part(box(PITCH * 0.9, 0.035, 1.02), '#8d3c57', 0.55, { at: [bayX(i), DECK + 0.012, 0.02] }))
  // cockpit on the roof, behind the nose hinge
  const hump = bendGeo(ball(1, 56, 32), p => { p.x *= p.x > 0 ? 0.86 : 1.65; p.y *= 0.5; p.z *= 0.62 })
  hull.push(part(weldNormals(hump), p => (p.x > 0.28 && p.y > 0.12 && p.y < 0.36 && Math.abs(((Math.atan2(p.z, p.x) * 3.2) % 1 + 1) % 1 - 0.5) < 0.42 ? col('#1c2b3a') : col(WHITE)), 0.25, { at: [2.18, CY + R + 0.12, 0] }))
  // wings, tailplanes, fin
  const wing = aerofoil({ span: 3.25, root: 2.1, tip: 0.72, sweep: 1.75, rise: 0.5, thick: 0.17 }), stab = aerofoil({ span: 1.5, root: 1.05, tip: 0.45, sweep: 0.8, rise: 0.12, thick: 0.08 })
  for (const s of [1, -1]) {
    const w = s > 0 ? wing : mirror(wing), t = s > 0 ? stab : mirror(stab)
    hull.push(part(w, p => (Math.abs(p.z) > 2.86 ? col(PINK) : col('#f3eae6')), 0.34, { at: [0.1, CY - 0.92, s * 0.72] }), part(t, '#f3eae6', 0.34, { at: [-4.35, CY + 0.42, s * 0.28] }))
    const e = new THREE.LatheGeometry([[0.02, -0.62], [0.16, -0.55], [0.27, -0.25], [0.335, 0.1], [0.335, 0.36], [0.3, 0.44], [0.265, 0.4], [0.25, 0.2]].map(p => new THREE.Vector2(...(p as [number, number]))), 40)
    const at: [number, number, number] = [0.12, CY - 1.13, s * 2.25]
    hull.push(part(e, p => (p.y > 0.33 ? col(METAL) : col(LEAF)), 0.3, { at, turn: [0, 0, -Math.PI / 2] }), part(new THREE.CircleGeometry(0.262, 32), INK, 0.6, { at: [at[0] + 0.22, at[1], at[2]], turn: [0, Math.PI / 2, 0] }), part(new THREE.ConeGeometry(0.09, 0.2, 20), PINK, 0.4, { at: [at[0] + 0.3, at[1], at[2]], turn: [0, 0, -Math.PI / 2] }))
    hull.push(part(box(0.5, 0.3, 0.07), '#f3eae6', 0.4, { at: [at[0] - 0.32, at[1] + 0.35, at[2]], turn: [0, 0, -0.25] }))
  }
  const fin = aerofoil({ span: 1.72, root: 1.5, tip: 0.72, sweep: 1.05, rise: 0, thick: 0.09 }); fin.rotateX(-Math.PI / 2)
  hull.push(part(fin, p => (p.y > 1.5 ? col(PINK) : col(LEAF)), 0.34, { at: [-4.15, CY + 0.62, 0] }))
  for (const s of [1, -1]) { const g = new THREE.ExtrudeGeometry(markShapes(), { depth: 1.2, bevelEnabled: false, curveSegments: 14 }); g.translate(-50, -50, 0); g.scale(0.0098, -0.0098, 0.0098); const ix = g.index; if (ix) for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t) } else { const a = g.attributes.position; for (let i = 0; i < a.count; i += 3) { const p = [a.getX(i), a.getY(i), a.getZ(i)]; a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)); a.setXYZ(i + 1, p[0], p[1], p[2]) } } g.computeVertexNormals(); hull.push(part(g, WHITE, 0.5, { at: [-4.72, CY + 1.42, s > 0 ? 0.075 : -0.087] })) }
  // landing gear
  const wheel = (x: number, z: number, r: number) => hull.push(part(tube(r, r, 0.14, 28), INK, 0.8, { at: [x, r, z], turn: [Math.PI / 2, 0, 0] }), part(tube(r * 0.5, r * 0.5, 0.16, 20), METAL, 0.3, { at: [x, r, z], turn: [Math.PI / 2, 0, 0] }, 0.5))
  for (const z of [-0.14, 0.14]) wheel(2.35, z, 0.2)
  for (const x of [-0.75, -1.27]) for (const z of [-0.78, -0.58, 0.58, 0.78]) wheel(x, z, 0.24)
  hull.push(part(tube(0.05, 0.05, 0.5, 12), METAL, 0.3, { at: [2.35, 0.42, 0] }, 0.6)); for (const z of [-0.68, 0.68]) hull.push(part(tube(0.07, 0.07, 0.6, 12), METAL, 0.3, { at: [-1.01, 0.48, z] }, 0.6), part(box(0.62, 0.08, 0.1), METAL, 0.4, { at: [-1.01, 0.25, z] }))
  const body = new THREE.Mesh(join(hull), mat); body.castShadow = body.receiveShadow = true; group.add(body)

  // the nose swings up around a hinge on the roof
  const nose = new THREE.Group(); nose.position.set(X1, CY + R, 0)
  const ng = join([part(weldNormals(skin(X1, TIP - 0.0001, 0, TAU, 1, false, 44, 96)), livery, 0.32, {}, 0, true), part(weldNormals(skin(X1, TIP - 0.12, 0, TAU, 0.93, true, 24, 64)), BLUSH, 0.7), rim(X1 + 0.02, 0, TAU, R * 0.965, 0.05, LEAF, 96),
    part(ball(0.13, 24, 18), PINK, 0.35, { at: [TIP - 0.05, yAt(TIP - 0.02), 0] })])
  ng.translate(-X1, -(CY + R), 0)
  const nm = new THREE.Mesh(ng, mat); nm.castShadow = nm.receiveShadow = true; nose.add(nm); group.add(nose)

  const plate = new THREE.Mesh(new THREE.BoxGeometry(PITCH * 0.94, 0.05, 1.08), new THREE.MeshBasicMaterial({ color: '#ffd23c' })); plate.visible = false; group.add(plate)
  return { group, nose, plate }
}

/** The small plane that flies on the map. */
export function miniPlane(paint: string) {
  const body = bendGeo(ball(1, 24, 16), p => { p.x *= 2.4; p.y *= 0.42; p.z *= 0.42; if (p.x < 0) p.y += p.x * p.x * 0.05 })
  const w = aerofoil({ span: 2.1, root: 1.1, tip: 0.4, sweep: 1, rise: 0.15, thick: 0.1 }), t = aerofoil({ span: 0.8, root: 0.6, tip: 0.3, sweep: 0.4, rise: 0, thick: 0.06 }), f = aerofoil({ span: 0.95, root: 0.9, tip: 0.4, sweep: 0.6, rise: 0, thick: 0.07 }); f.rotateX(-Math.PI / 2)
  const g = join([part(body, WHITE, 0.4), part(w, WHITE, 0.4, { at: [0.2, -0.1, 0.2] }), part(mirror(w), WHITE, 0.4, { at: [0.2, -0.1, -0.2] }), part(t, WHITE, 0.4, { at: [-1.9, 0.2, 0.1] }), part(mirror(t), WHITE, 0.4, { at: [-1.9, 0.2, -0.1] }), part(f, paint, 0.4, { at: [-1.8, 0.3, 0] })])
  g.rotateX(Math.PI / 2) // on the map, up is +z
  return g
}
