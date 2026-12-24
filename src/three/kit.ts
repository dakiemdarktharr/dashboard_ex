import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Paint = string | ((p: THREE.Vector3, n: THREE.Vector3) => THREE.Color)
const cache = new Map<string, THREE.Color>()
export const col = (hex: string) => { let c = cache.get(hex); if (!c) cache.set(hex, (c = new THREE.Color(hex))); return c }
export const mix = (a: string, b: string, t: number) => col(a).clone().lerp(col(b), THREE.MathUtils.clamp(t, 0, 1))
export const smooth = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
export function noise(x: number, y: number, z: number) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t)
  const u = f(x - X), v = f(y - Y), w = f(z - Z), L = THREE.MathUtils.lerp
  const c = (i: number, j: number, k: number) => hash(X + i, Y + j, Z + k)
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w)
}

/** Moves every vertex. */
export function bendGeo(g: THREE.BufferGeometry, fn: (p: THREE.Vector3) => void) {
  const a = g.attributes.position, p = new THREE.Vector3()
  for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); fn(p); a.setXYZ(i, p.x, p.y, p.z) }
  g.computeVertexNormals()
  return g
}
/** Spheres and lathes have a seam where normals do not match. This joins them. */
export function weldNormals(g: THREE.BufferGeometry) {
  const a = g.attributes.position, n = g.attributes.normal, m = new Map<string, THREE.Vector3>(), key = (i: number) => `${a.getX(i).toFixed(4)},${a.getY(i).toFixed(4)},${a.getZ(i).toFixed(4)}`
  for (let i = 0; i < a.count; i++) { const k = key(i), v = m.get(k) ?? new THREE.Vector3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); m.set(k, v) }
  for (let i = 0; i < a.count; i++) { const v = m.get(key(i))!.clone().normalize(); n.setXYZ(i, v.x, v.y, v.z) }
  return g
}

export interface Place { at?: [number, number, number]; turn?: [number, number, number]; size?: number | [number, number, number] }
/** One painted piece, ready to be merged. Colour, roughness and metalness live on the vertices, so a whole model is one draw call. */
export function part(g: THREE.BufferGeometry, paint: Paint, rough = 0.5, place: Place = {}, metal = 0, perFace = false) {
  const s = place.size ?? 1, m = new THREE.Matrix4().compose(
    new THREE.Vector3(...(place.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(place.turn ?? [0, 0, 0]))),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s))
  const q = g.index ? g.toNonIndexed() : g.clone()
  const pos = q.attributes.position, nor = q.attributes.normal, c = new Float32Array(pos.count * 3), r = new Float32Array(pos.count * 2), p = new THREE.Vector3(), n = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    if (typeof paint !== 'string') {
      if (perFace) { const f = i - (i % 3); p.set(0, 0, 0); for (let j = 0; j < 3; j++) p.add(n.fromBufferAttribute(pos, f + j)); p.divideScalar(3) } else p.fromBufferAttribute(pos, i)
      n.fromBufferAttribute(nor, i)
    }
    const k = typeof paint === 'string' ? col(paint) : paint(p, n)
    c.set([k.r, k.g, k.b], i * 3); r.set([rough, metal], i * 2)
  }
  for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k)
  q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.setAttribute('aSurface', new THREE.BufferAttribute(r, 2))
  q.applyMatrix4(m)
  return q
}
export const join = (parts: THREE.BufferGeometry[]) => { const g = mergeGeometries(parts); if (!g) throw new Error('merge failed'); return g }

export const ball = (r = 1, w = 40, h = 28) => new THREE.SphereGeometry(r, w, h)
export const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)
export const tube = (a: number, b: number, h: number, seg = 24) => new THREE.CylinderGeometry(a, b, h, seg)
/** A leaf that starts at the origin, grows along +y and curls towards +z. */
export function leaf(len: number, wide: number, curl: number) {
  const g = new THREE.PlaneGeometry(1, 1, 6, 12); g.translate(0, 0.5, 0)
  const back = g.clone(); const ix = back.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t) }
  const f = (z: number) => (p: THREE.Vector3) => { const t = p.y, w = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08) ** 0.7) * wide, x = p.x * w; p.set(x, t * len * (1 - curl * 0.25 * t), curl * len * t * t - Math.abs(x) * 0.5 + z) }
  bendGeo(g, f(0.004)); bendGeo(back, f(-0.004))
  return join([part(g, '#ffffff'), part(back, '#ffffff')])
}

export interface Age { value: number }
/** The shared painted material. `age` 0 is just picked, 1 is spoiled: brown patches spread and the shape sags. */
export function painted(age: Age = { value: 0 }, droop = 0.12, spots = 1) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true })
  m.onBeforeCompile = s => {
    s.uniforms.uAge = age as THREE.IUniform; s.uniforms.uDroop = { value: droop }; s.uniforms.uSpots = { value: spots }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aSurface; varying vec2 vSurface; varying vec3 vRaw; uniform float uAge; uniform float uDroop;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSurface = aSurface; vRaw = position;
      float sag = uAge * uDroop, up = max(position.y, 0.);
      transformed.xz += sag * up * up * 1.9 * position.xz;
      transformed.y -= sag * up * up * (.5 + length(position.xz) * 1.6);
      transformed.xz *= 1. + sag * .5 * (1. - min(up, 1.));`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vSurface; varying vec3 vRaw; uniform float uAge; uniform float uSpots;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uAge > .001) {
        float n = n3(vRaw * 7.) * .65 + n3(vRaw * 19.) * .35;
        float spot = smoothstep(.92 - uAge * .46, 1. - uAge * .46, n + .06);
        vec3 dull = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3,.5,.2))) * vec3(.95,.78,.5), uAge * .42);
        diffuseColor.rgb = mix(dull, vec3(.075,.035,.02), spot * .82 * uSpots);
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vSurface.x, .85, uAge * .6);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
  }
  return m
}
