import * as THREE from 'three'
import type { Kind } from '../domain.ts'
import { ball, bendGeo, box, col, join, leaf, mix, noise, part, smooth, tube, weldNormals, type Paint } from './kit.ts'

const TAU = Math.PI * 2
const fib = (n: number, i: number) => { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r) }
const facing = (d: THREE.Vector3) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); return [e.x, e.y, e.z] as [number, number, number] }
const tint = (g: THREE.BufferGeometry, paint: Paint, rough: number, place = {}) => part(g, paint, rough, place)

function mango() {
  const shape = (p: THREE.Vector3) => { p.x *= 0.86; p.z *= 0.8; p.y *= 1.08; p.x += 0.2 * p.y * p.y - 0.06 + 0.1 * p.y; const f = 1 + 0.03 * noise(p.x * 2 + 5, p.y * 2, p.z * 2); p.multiplyScalar(f) }
  const skin: Paint = p => { const n = noise(p.x * 2.2 + 9, p.y * 2.2, p.z * 2.2) * 0.5; const c = mix('#ffb41f', '#f2402c', smooth(-0.15, 0.75, p.x * 0.75 + p.y * 0.35 + n - 0.2)); return c.lerp(col('#8fb02e'), smooth(0.1, 0.95, -p.x * 0.6 - p.y * 0.5 + n - 0.15)) }
  return [
    part(weldNormals(bendGeo(ball(0.5, 64, 44), shape)), skin, 0.36),
    part(tube(0.018, 0.028, 0.14, 10), '#6b4a22', 0.8, { at: [0.12, 0.6, 0], turn: [0, 0, -0.2] }),
    tint(leaf(0.52, 0.2, 0.5), '#2f8f46', 0.45, { at: [0.12, 0.62, 0], turn: [0.35, 0.9, -1.25] }),
  ]
}
function tulip() {
  const out: THREE.BufferGeometry[] = [], heads: [number, number, number, string][] = [[0, 1.12, 0, '#ff4f86'], [-0.27, 1, 0.1, '#ffd23c'], [0.27, 1.02, 0.08, '#ff7a3d'], [-0.12, 0.93, 0.3, '#ff4f86'], [0.16, 0.9, 0.31, '#fff1ea'], [-0.17, 1.1, -0.2, '#ff7a3d'], [0.2, 1.13, -0.2, '#ffd23c']]
  for (const [x, y, z, c] of heads) {
    const g = ball(0.155, 48, 26)
    bendGeo(g, p => { const a = Math.atan2(p.z, p.x), t = p.y / 0.155, up = smooth(-0.1, 1, t), k = (1 + 0.13 * Math.abs(Math.cos(a * 1.5)) * up) * (t > 0.3 ? 1 - 0.1 * (t - 0.3) : 1); p.x *= k; p.z *= k; p.y = p.y * 1.32 + up * 0.075 * Math.cos(a * 3) - (t > 0.82 ? (t - 0.82) * 0.5 : 0) })
    out.push(part(weldNormals(g), p => mix(c, '#7a1030', smooth(0.17, 0.26, p.y) * 0.35).lerp(col('#d9e27a'), smooth(-0.1, -0.21, p.y) * 0.7), 0.42, { at: [x, y, z], turn: [z * 0.5, a7(x), -x * 0.6] }))
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x * 0.15, 0.1, z * 0.15), new THREE.Vector3(x * 0.5, 0.55, z * 0.5), new THREE.Vector3(x, y - 0.14, z))
    out.push(part(new THREE.TubeGeometry(curve, 10, 0.022, 8), '#58a03c', 0.6))
  }
  for (const [a, l] of [[0.4, 0.72], [2.1, 0.62], [3.7, 0.7], [5.3, 0.6]]) out.push(tint(leaf(l, 0.17, 0.35), '#3f9440', 0.5, { at: [Math.sin(a) * 0.09, 0.28, Math.cos(a) * 0.09], turn: [0.25, a, 0] }))
  const wrap = new THREE.CylinderGeometry(0.34, 0.12, 0.56, 48, 6, true)
  bendGeo(wrap, p => { const a = Math.atan2(p.z, p.x), t = (p.y + 0.28) / 0.56, k = 1 + 0.07 * Math.sin(a * 9) * t; p.x *= k; p.z *= k; p.y += 0.05 * Math.cos(a * 4) * t })
  const inside = wrap.clone(), ix = inside.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t) } inside.computeVertexNormals()
  out.push(part(weldNormals(wrap), '#fff3ea', 0.75, { at: [0, 0.3, 0] }), part(inside, '#e8cfc4', 0.8, { at: [0, 0.3, 0], size: 0.985 }))
  out.push(part(new THREE.TorusGeometry(0.185, 0.03, 12, 40), '#0b5d45', 0.5, { at: [0, 0.2, 0], turn: [Math.PI / 2, 0, 0] }))
  return out
}
const a7 = (x: number) => x * 7
function tuna() {
  const L = 1.5, R = (t: number) => 0.27 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.85) + 0.012, fish: THREE.BufferGeometry[] = []
  const g = new THREE.CylinderGeometry(1, 1, 1, 44, 60, false)
  bendGeo(g, p => { const t = THREE.MathUtils.clamp(p.y + 0.5, 0, 1), r = R(1 - t), z = p.x, y = p.z; p.set((t - 0.5) * L, y * r * 1.12, z * r * 0.8) })
  fish.push(part(weldNormals(g), p => { const t = p.x / L + 0.5, r = R(1 - t) * 1.12, v = p.y / r; return mix('#e9eef2', '#23456e', smooth(-0.05, 0.3, v + 0.05 * Math.sin(p.x * 22))).lerp(col('#fbfbf7'), smooth(-0.35, -0.8, v)) }, 0.26, {}, 0.15))
  const fin = (l: number, w: number, c: string, at: [number, number, number], turn: [number, number, number]) => fish.push(part(new THREE.ConeGeometry(w, l, 14), c, 0.4, { at, turn, size: [1, 1, 0.16] }))
  fin(0.34, 0.09, '#1d3a5e', [-0.79, 0.15, 0], [0, 0, 0.5]); fin(0.34, 0.09, '#1d3a5e', [-0.79, -0.15, 0], [0, 0, Math.PI - 0.5])
  fin(0.26, 0.1, '#ffc531', [0.02, 0.33, 0], [0, 0, 0.7]); fin(0.24, 0.08, '#ffc531', [-0.14, -0.27, 0], [0, 0, Math.PI - 0.7]); fin(0.2, 0.1, '#1d3a5e', [0.26, 0.33, 0], [0, 0, 0.6])
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) fin(0.06, 0.022, '#ffc531', [-0.3 - i * 0.075, s * (0.225 - i * 0.034), 0], [0, 0, s > 0 ? 0.6 : Math.PI - 0.6])
  fish.push(part(new THREE.ConeGeometry(0.07, 0.36, 14), '#1d3a5e', 0.4, { at: [0.2, -0.03, 0.2], turn: [0.15, 0.2, 1.75], size: [1, 1, 0.2] }))
  fish.push(part(ball(0.052, 20, 16), '#fff8e8', 0.2, { at: [0.55, 0.06, 0.158], size: [1, 1, 0.5] }), part(ball(0.032, 16, 12), '#151019', 0.1, { at: [0.556, 0.061, 0.182], size: [1, 1, 0.5] }))
  const gill = new THREE.TorusGeometry(0.15, 0.008, 8, 24, 2); fish.push(part(gill, '#5b7794', 0.4, { at: [0.34, 0.01, 0.17], turn: [0, 0.25, 2.2] }))
  const f = join(fish); f.rotateZ(0.8); f.translate(0.02, 0.62, 0.02)
  const out = [f]
  for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 0.46 * Math.sqrt((i + 0.5) / 46), h = 0.24 * (1 - (r / 0.5) ** 2); out.push(part(box(0.16, 0.14, 0.15), i % 3 ? '#dff1f6' : '#ffffff', 0.12, { at: [Math.cos(a) * r * 1.05, h * 0.75 + 0.05, Math.sin(a) * r * 0.75], turn: [i * 1.3, i * 2.1, i * 0.7] })) }
  return out
}
function strawberry() {
  const R = (d: THREE.Vector3) => { const y = d.y, w = 0.5 * (1 + 0.2 * y - 0.08 * y * y); return new THREE.Vector3(d.x * w, y * (0.51 - 0.15 * y), d.z * w * 0.95) }
  const g = bendGeo(ball(1, 60, 44), p => { p.copy(R(p.clone().normalize())) })
  const out = [part(weldNormals(g), p => mix('#e3122f', '#ff5a3c', smooth(0.05, 0.4, p.y) * 0.55), 0.3)]
  const N = 92; for (let i = 0; i < N; i++) { const d = fib(N, i); if (d.y > 0.72) continue; const p = R(d), n = new THREE.Vector3(d.x, d.y * 0.7 + (d.y < 0 ? -0.05 : 0), d.z).normalize(); out.push(part(ball(0.02, 8, 6), '#ffd76a', 0.35, { at: [p.x, p.y, p.z], turn: facing(n), size: [0.8, 0.5, 1.35] })) }
  for (let i = 0; i < 9; i++) out.push(tint(leaf(0.36 + (i % 3) * 0.05, 0.15, -0.35), '#3c9a3a', 0.5, { at: [0, 0.345, 0], turn: [1.2 + (i % 2) * 0.12, (i / 9) * TAU, 0] }))
  out.push(part(tube(0.025, 0.035, 0.2, 10), '#59a83e', 0.6, { at: [0.02, 0.43, 0], turn: [0, 0, -0.25] }))
  const s = join(out); s.rotateZ(-0.16); s.rotateX(0.05); return [s]
}
function oyster() {
  const shell = (inside: boolean) => {
    const g = ball(0.52, 72, 30)
    bendGeo(g, p => { const a = Math.atan2(p.z, p.x), rad = Math.hypot(p.x, p.z) / 0.52, wob = 1 + 0.05 * Math.sin(a * 7) + 0.035 * Math.sin(a * 13 + 1); p.x *= wob * 1.05; p.z *= wob * 0.86; const rim = p.y; p.y = rim < 0 ? rim * 0.46 : inside ? -rim * 0.34 : rim * 0.1; if (rim < 0) p.y += 0.022 * Math.sin(rad * 26 + Math.sin(a * 3)) * rad })
    return part(weldNormals(g), (p, n) => (n.y > 0.15 ? mix('#fff6f2', '#c9b6d6', smooth(0.25, 0.55, Math.hypot(p.x, p.z))) : mix('#6d6672', '#c9bcae', noise(p.x * 9, p.y * 22, p.z * 9))), 0.32)
  }
  const top = shell(true); top.rotateX(Math.PI); top.translate(0, 0, 0.45); top.rotateX(-1.02); top.translate(0, 0.08, -0.45)
  const flesh = bendGeo(ball(0.34, 40, 24), p => { const a = Math.atan2(p.z, p.x); p.x *= 1 + 0.08 * Math.sin(a * 5); p.y *= 0.3; p.z *= 0.8 })
  const all = join([shell(true), top, part(weldNormals(flesh), p => mix('#f6e3d3', '#b9a7a0', smooth(0.2, 0.36, Math.hypot(p.x, p.z))), 0.16, { at: [0, -0.06, 0.02] }), part(ball(0.13, 32, 24), '#fffaf6', 0.1, { at: [0.09, 0.08, 0.1] })])
  all.rotateX(0.16); return [all]
}
function avocado() {
  const pear = (p: THREE.Vector3) => { const y = p.y / 0.5, k = y > 0 ? 1 - 0.42 * smooth(0, 1, y) : 1; p.x *= 0.82 * k; p.z *= 0.82 * k; p.y *= y > 0 ? 1.36 : 0.92 }
  const skin: Paint = p => mix('#2f4a24', '#5b7a2c', noise(p.x * 14, p.y * 14, p.z * 14))
  const whole = bendGeo(ball(0.5, 60, 44), p => { pear(p); p.multiplyScalar(1 + 0.03 * noise(p.x * 17, p.y * 17, p.z * 17)) })
  const face = bendGeo(ball(0.5, 72, 60), p => { pear(p); if (p.z > 0) p.z *= 0.05 })
  const rim = (p: THREE.Vector3) => { const y = p.y / 0.5, k = p.y > 0 ? 1 - 0.42 * smooth(0, 1, p.y / 0.68) : 1, sy = p.y > 0 ? p.y / 0.68 : p.y / 0.46; void y; return Math.hypot(p.x / (0.41 * k), sy) }
  const half = [part(weldNormals(face), (p, n) => (n.z > 0.35 ? mix('#f6ec9b', '#86b03a', smooth(0.62, 0.97, rim(p))) : skin(p, n)), 0.42), part(ball(0.19, 40, 28), p => mix('#8a4a22', '#b56a34', noise(p.x * 9, p.y * 9, p.z * 9)), 0.28, { at: [0, -0.1, 0.05] })]
  const h = join(half); h.rotateX(-0.14); h.rotateY(0.28); h.translate(-0.2, 0.46, 0.24)
  return [h, part(weldNormals(whole), skin, 0.5, { at: [0.24, 0.44, -0.2], turn: [0, 0, -0.16], size: 0.96 }), part(tube(0.02, 0.028, 0.08, 8), '#7b5a2c', 0.8, { at: [0.35, 1.12, -0.2] })]
}
function vaccine() {
  const prof = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 56)
  const vial = (s: number, at: [number, number, number], cap: string, lvl: number) => {
    const g = [
      part(prof([[0, 0], [0.24, 0], [0.28, 0.02], [0.3, 0.06], [0.3, lvl]]), '#ff9db8', 0.12), part(prof([[0.3, lvl], [0.3, 0.72], [0.285, 0.8], [0.2, 0.88], [0.15, 0.93], [0.15, 1]]), '#dff0f2', 0.08),
      part(prof([[0.306, 0.18], [0.306, 0.26]]), '#0b5d45', 0.6), part(prof([[0.306, 0.26], [0.306, 0.58]]), '#fffaf6', 0.6),
      part(box(0.2, 0.035, 0.01), '#2b0f1a', 0.6, { at: [0, 0.46, 0.306] }), part(box(0.13, 0.035, 0.01), '#2b0f1a', 0.6, { at: [-0.035, 0.38, 0.306] }),
      part(prof([[0.15, 0.97], [0.19, 0.98], [0.2, 1], [0.2, 1.1], [0.19, 1.12], [0, 1.12]]), '#d6dade', 0.25, {}, 0.8), part(prof([[0.2, 1.11], [0.215, 1.13], [0.215, 1.19], [0.19, 1.215], [0, 1.215]]), cap, 0.4),
    ]
    const j = join(g); j.scale(s, s, s); j.translate(...at); return j
  }
  return [vial(0.95, [0.1, 0, 0], '#ff5c8a', 0.5), vial(0.62, [-0.36, 0, 0.18], '#ffb41f', 0.42)]
}
function pineapple() {
  const R = (d: THREE.Vector3) => new THREE.Vector3(d.x * 0.36, d.y * 0.47, d.z * 0.36), out: THREE.BufferGeometry[] = [part(ball(1, 40, 30), '#b9741a', 0.6, { size: [0.355, 0.465, 0.355] })]
  const N = 118; for (let i = 0; i < N; i++) { const d = fib(N, i), p = R(d), n = new THREE.Vector3(d.x / 0.36, d.y / 0.47, d.z / 0.36).normalize(), t = facing(n); out.push(part(ball(0.066, 10, 8), q => mix('#e88f1c', '#ffc93a', smooth(-0.02, 0.05, q.y)), 0.42, { at: [p.x, p.y, p.z], turn: t, size: [1, 0.55, 1] }), part(new THREE.ConeGeometry(0.014, 0.05, 6), '#6f8b2b', 0.6, { at: [p.x + n.x * 0.045, p.y + n.y * 0.045, p.z + n.z * 0.045], turn: t })) }
  for (let i = 0; i < 30; i++) { const k = i / 30; out.push(tint(leaf(0.26 + k * 0.32, 0.09, 0.55 - k * 0.45), i % 2 ? '#2e8a4b' : '#4aa04a', 0.45, { at: [Math.sin(i * 2.4) * 0.05, 0.4 + k * 0.1, Math.cos(i * 2.4) * 0.05], turn: [0.75 * (1 - k), i * 2.4, 0] })) }
  return out
}

const makers: Record<Kind, () => THREE.BufferGeometry[]> = { mango, tulip, tuna, strawberry, oyster, avocado, vaccine, pineapple }
/** Room each one takes: width, height, depth. Everything stands on y = 0 and fits one bay. */
const FIT: Partial<Record<Kind, [number, number, number]>> = { tuna: [1, 1.2, 0.95], oyster: [0.98, 1, 0.95] }
export const DROOP: Record<Kind, number> = { mango: 0.12, tulip: 0.42, tuna: 0.03, strawberry: 0.16, oyster: 0.02, avocado: 0.08, vaccine: 0, pineapple: 0.12 }

const built = new Map<Kind, THREE.BufferGeometry>()
export function goodsGeometry(kind: Kind) {
  let g = built.get(kind)
  if (!g) {
    g = join(makers[kind]()); g.computeBoundingBox()
    const b = g.boundingBox!, s = b.getSize(new THREE.Vector3()), [w, h, d] = FIT[kind] ?? [0.92, 1.14, 0.92], k = Math.min(w / s.x, h / s.y, d / s.z)
    g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(k, k, k); g.computeBoundingBox(); g.computeBoundingSphere()
    built.set(kind, g)
  }
  return g
}
export const goodsHeight = (kind: Kind) => goodsGeometry(kind).boundingBox!.max.y
