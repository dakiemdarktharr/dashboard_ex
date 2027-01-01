import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { BAYS, FAMILIES, NIGHTS, type Family, type Kind } from '../domain.ts'
import { DROOP, goodsGeometry } from './goods.ts'
import { painted } from './kit.ts'
import { FEWER_PIXELS, FULL, NO_SHADOWS, Pace, TOO_SLOW } from './pace.ts'
import { bayX, buildPlane, DECK, LENGTH, PITCH, TAIL, TIP, X0, X1 } from './plane.ts'
import { buildWorld, cityPoint, MAP_H, MAP_W } from './world.ts'

// One canvas for the whole site. World units are CSS pixels of the document, with y pointing up,
// so every 3D object can be placed exactly on the HTML element that stands for it.

export interface Aboard { key: string; kind: Kind; bay: number }
export interface Scene {
  plane: { flight: string; goods: Aboard[]; balance: number } | null
  map: { at: Record<string, number>; picked: string; detour: boolean } | null
  stacks: { family: Family | null; night: number | null } | null
  age: number
}
interface Pose { x: number; y: number; z: number; s: number; rx: number; ry: number; rz: number }
const LIFT = 0.22, TURN = -0.12, FOV = 20
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp
const outCubic = (t: number) => 1 - (1 - t) ** 3, inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const span = (a: number, b: number, t: number) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) }
const zero = (): Pose => ({ x: 0, y: 0, z: 0, s: 1, rx: LIFT, ry: 0, rz: 0 })

type Where = { bay: number; flight: string } | { el: HTMLElement }
interface Good { key: string; kind: Kind; obj: THREE.Group; mesh: THREE.Mesh; blob: THREE.Mesh; where: Where; from: Pose | null; cur: Pose; t0: number; dur: number; loading: boolean; dying: boolean; hover: number; hot: boolean; drag: boolean; spin: number; vspin: number; age: { value: number } }

export class Stage {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(FOV, 1, 10, 9000)
  private key = new THREE.DirectionalLight('#fff4ea', 2.4)
  private plane = buildPlane()
  private floor: THREE.Mesh
  private world = buildWorld()
  private stacks = new THREE.Group()
  private boxes!: THREE.InstancedMesh
  private slots: { night: number; level: number; family: Family }[] = []
  private goods = new Map<string, Good>()
  private spec: Scene = { plane: null, map: null, stacks: null, age: 0 }
  private W = 0; private H = 0; private top = 0; private raf = 0; private dirty = true; private last = 0; private pace = new Pace(); private over = false
  private phase: 'gone' | 'in' | 'stand' | 'away' | 'off' | 'shrink' = 'gone'
  private pt = 0; private flight = ''; private open = 0; private tilt = 0; private base: Pose = { ...zero(), s: 0 }; private pose: Pose = zero()
  private offDone: (() => void) | null = null
  private mapT = 0; private stackT = 0; private mapPose = zero(); private atNow: Record<string, number> = {}
  private pointer = new THREE.Vector2(); private dropBay: number | null = null
  /** Called once, when even the lightest drawing is too slow. By then the stage has stopped for good. */
  onTooSlow: (() => void) | null = null
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.toneMapping = THREE.NeutralToneMapping
    const pm = new THREE.PMREMGenerator(this.gl); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.55; pm.dispose()
    const k = this.key; k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.radius = 5; k.shadow.normalBias = 2.2; k.shadow.bias = -0.0006; this.scene.add(k, k.target)
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: '#3a0a1e', opacity: 0.26 })); this.floor.geometry.rotateX(-Math.PI / 2); this.floor.receiveShadow = true
    this.scene.add(this.plane.group, this.floor, this.world.group, this.stacks)
    this.plane.group.visible = this.floor.visible = this.world.group.visible = this.stacks.visible = false
    this.buildStacks(); this.resize()
    addEventListener('resize', () => { this.resize(); this.planeBase(); this.wake() })
    addEventListener('scroll', () => this.wake(), { passive: true })
    document.addEventListener('visibilitychange', () => { this.pace.rest(); this.wake() })
    canvas.addEventListener('webglcontextrestored', () => this.wake())
  }

  private buildStacks() {
    NIGHTS.forEach((n, night) => { let level = 0; for (const family of FAMILIES) for (let i = 0; i < Math.max(1, Math.round(n.tonnes[family] / 10)); i++) this.slots.push({ night, level: level++, family }) })
    const m = new THREE.MeshStandardMaterial({ roughness: 0.5 }), g = new THREE.BoxGeometry(0.78, 0.34, 0.78)
    this.boxes = new THREE.InstancedMesh(g, m, this.slots.length); this.boxes.castShadow = this.boxes.receiveShadow = true; this.boxes.frustumCulled = false
    this.slots.forEach((_, i) => this.boxes.setColorAt(i, new THREE.Color('#fff')))
    const base = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.12, 1.2), new THREE.MeshStandardMaterial({ color: '#5a2238', roughness: 0.7 })); base.position.y = -0.07; base.receiveShadow = true
    this.stacks.add(this.boxes, base)
  }

  private resize() {
    const scrolls = document.documentElement.scrollHeight > innerHeight + 2
    this.W = document.documentElement.clientWidth; this.H = innerHeight + (scrolls ? 320 : 0)
    this.gl.setPixelRatio(Math.min(devicePixelRatio, this.pace.level >= FEWER_PIXELS ? 1 : this.W < 700 ? 1.75 : 2)); this.gl.setSize(this.W, this.H, false)
    this.canvas.style.width = `${this.W}px`; this.canvas.style.height = `${this.H}px`
    this.cam.aspect = this.W / this.H; this.cam.position.z = this.H / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)); this.cam.far = this.cam.position.z + 3000; this.cam.near = Math.max(10, this.cam.position.z - 1500); this.cam.updateProjectionMatrix()
    const c = this.key.shadow.camera, r = Math.max(this.W, this.H) * 0.62; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 10; c.far = 5000; c.updateProjectionMatrix()
    this.dirty = true
  }

  // ---- where things belong, read from the page ----
  private rect(el: Element) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 - this.W / 2, bottom: -(r.bottom + scrollY), mid: -(r.top + r.height / 2 + scrollY), w: r.width, h: r.height } }
  private planeBase() {
    const el = document.querySelector('[data-plane]'); if (!el) return
    const r = this.rect(el), s = r.w / LENGTH
    this.base = { x: r.x - ((TAIL + TIP) / 2) * s, y: r.bottom, z: 0, s, rx: LIFT, ry: TURN, rz: 0 }
  }
  private anchor(el: HTMLElement): Pose { const r = this.rect(el), s = Math.min(r.w / 1.04, r.h / 1.22); return { x: r.x, y: r.bottom + s * 0.05, z: 30, s, rx: LIFT, ry: 0, rz: 0 } }

  /** Call after every render of the page. Finds what changed and starts the moves. */
  sync(spec: Scene) {
    const now = performance.now(), was = this.spec; this.spec = spec; this.resizeIfNeeded(); this.planeBase()
    const wants = new Map<string, { kind: Kind; where: Where }>()
    for (const el of document.querySelectorAll<HTMLElement>('[data-good]')) wants.set(el.dataset.key!, { kind: el.dataset.good as Kind, where: { el } })
    if (spec.plane) for (const g of spec.plane.goods) wants.set(g.key, { kind: g.kind, where: { bay: g.bay, flight: spec.plane.flight } })

    // the plane
    if (spec.plane) {
      // Returning to this flight during its exit cancels the pending disappearance.
      if (this.phase === 'gone' || this.phase === 'shrink' || (this.phase === 'away' && this.flight === spec.plane.flight)) this.enter(spec.plane.flight, now)
      else if (this.flight !== spec.plane.flight && this.phase !== 'off' && this.phase !== 'away') { this.phase = 'away'; this.pt = now }
    } else if (this.phase !== 'gone' && this.phase !== 'off') { if (spec.map && !this.calm) { if (this.phase !== 'shrink') { this.phase = 'shrink'; this.pt = now } } else if (this.phase !== 'away') { this.phase = 'away'; this.pt = now } }
    if (spec.map && !was.map) { this.mapT = now; this.atNow = { ...spec.map.at } }
    if (spec.stacks && !was.stacks) this.stackT = now

    // cargo that is no longer wanted under its old name can become something else of the same kind
    // (never between two flights, where the same kind means different freight)
    const spare = [...this.goods.values()].filter(g => !wants.has(g.key)), changed = !!was.plane && !!spec.plane && was.plane.flight !== spec.plane.flight
    let order = 0
    for (const [key, w] of wants) {
      let g = this.goods.get(key)
      // Booking IDs restart each shift, but the mesh is specific to the goods.
      if (g && g.kind !== w.kind) { this.drop(g); g = undefined }
      if (!g) {
        const i = changed ? -1 : spare.findIndex(s => s.kind === w.kind && !('bay' in w.where && this.flight !== w.where.flight) && s.obj.visible && (!('bay' in s.where) || !spec.plane))
        if (i >= 0) { g = spare.splice(i, 1)[0]; this.goods.delete(g.key); g.key = key; this.goods.set(key, g); g.where = w.where; g.dying = false; this.send(g, now, 720, Math.min(order++ * 35, 280)); continue }
        g = this.make(key, w.kind, w.where); g.t0 = now + 160 + Math.min(order++ * 45, 320); g.dur = 420
        const p = this.target(g); g.cur = { ...p, s: 0.001 }; g.from = this.calm || 'bay' in w.where ? null : { ...g.cur }
        continue
      }
      const a = g.where, b = w.where, same = 'bay' in a ? 'bay' in b && a.bay === b.bay && a.flight === b.flight : 'el' in b && a.el === b.el
      if (!same || g.dying) { g.loading = 'el' in a && 'bay' in b; g.dying = false; const remount = 'el' in a && 'el' in b; g.where = b; this.send(g, now, remount ? 380 : 780, g.drag ? 0 : Math.min(order++ * 70, 350)) }
    }
    for (const g of spare) if (!g.dying && !('bay' in g.where && (this.phase === 'away' || this.phase === 'off' || this.phase === 'shrink'))) { g.dying = true; this.send(g, now, 200, 0) }
    // Finish the switch before drawing so the new plane never inherits the exit pose.
    if (this.calm && this.phase === 'away') this.leave(now)
    this.dirty = true; this.wake()
  }
  /** For a page that swapped one model for another without changing what the stage was asked for. */
  refresh() { if (this.phase !== 'off') this.sync(this.spec) }
  private resizeIfNeeded() { const scrolls = document.documentElement.scrollHeight > innerHeight + 2; if (document.documentElement.clientWidth !== this.W || this.H !== innerHeight + (scrolls ? 320 : 0)) this.resize() }
  private enter(flight: string, now: number) { this.flight = flight; this.phase = this.calm ? 'stand' : 'in'; this.pt = now; this.plane.group.visible = this.floor.visible = true; this.open = this.calm ? 1 : 0 }
  private send(g: Good, now: number, dur: number, delay: number) { g.from = { ...g.cur }; g.t0 = now + delay; g.dur = dur }
  private make(key: string, kind: Kind, where: Where): Good {
    const age = { value: 0 }, obj = new THREE.Group(), mesh = new THREE.Mesh(goodsGeometry(kind), painted(age, DROOP[kind], kind === 'vaccine' ? 0 : 1)); mesh.castShadow = mesh.receiveShadow = true
    const blob = new THREE.Mesh(blobGeo, blobMat); blob.position.y = 0.01; obj.add(mesh, blob); this.scene.add(obj)
    const g: Good = { key, kind, obj, mesh, blob, where, from: null, cur: zero(), t0: 0, dur: 1, loading: false, dying: false, hover: 0, hot: false, drag: false, spin: 0, vspin: 0, age }
    this.goods.set(key, g); return g
  }

  /** The nose shuts and the plane flies out over the page. */
  takeOff(done: () => void) {
    if (this.calm || this.phase === 'gone') { this.phase = 'gone'; this.plane.group.visible = this.floor.visible = false; done(); return }
    const now = performance.now()
    // The new flight can be released before the previous plane has left the screen.
    if (this.phase === 'away' && this.spec.plane && this.flight !== this.spec.plane.flight) this.leave(now)
    this.phase = 'off'; this.pt = now; this.offDone = done; this.wake()
  }
  get flying() { return this.phase === 'off' }

  // ---- hands ----
  hover(key: string | null) { for (const g of this.goods.values()) g.hot = g.key === key; this.wake() }
  grab(key: string, x: number, y: number) { const g = this.goods.get(key); if (g) { g.drag = true; g.from = null; this.moveTo(x, y) } }
  moveTo(x: number, y: number) { this.pointer.set(x, y); this.dropBay = this.bayAt(x, y); this.wake(); return this.dropBay }
  release(key: string) { const g = this.goods.get(key), bay = this.dropBay; this.dropBay = null; if (g) { g.drag = false; this.send(g, performance.now(), 420, 0) } this.wake(); return bay }
  private bayAt(x: number, y: number) {
    // The labels have a fixed height even when the plane scales down.
    const label = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-bay]')
    if (label) return Number(label.dataset.bay)
    const u = (x - this.W / 2 - this.base.x) / this.base.s, v = (-(y + scrollY) - this.base.y) / this.base.s
    if (u < X0 - 0.6 || u > X1 + 0.6 || v < -1.2 || v > 4.2) return null
    return clamp(Math.floor((X1 - u) / PITCH), 0, BAYS - 1)
  }
  spin(key: string, dx: number) {
    const g = this.goods.get(key); if (!g) return
    const turn = dx * 0.011
    g.spin += turn
    g.vspin = this.calm ? 0 : turn * 60 // radians per second at the original 60 Hz feel
    this.wake()
  }

  // ---- drawing ----
  wake() { if (!this.raf && !this.over && !document.hidden) this.raf = requestAnimationFrame(this.tick) }
  private target(g: Good): Pose {
    if ('el' in g.where) return g.where.el.isConnected ? this.anchor(g.where.el) : g.cur
    const p = this.pose, v = new THREE.Vector3(bayX(g.where.bay), DECK + 0.03, 0.02).applyMatrix4(this.plane.group.matrixWorld)
    return { x: v.x, y: v.y, z: v.z, s: p.s * 1.1, rx: p.rx, ry: p.ry, rz: p.rz }
  }
  private near(a: number, b: number, rate: number, dt: number) { if (this.calm) return b; const n = b + (a - b) * Math.exp(-rate * dt); return Math.abs(n - b) < 0.0004 ? b : n }

  private tick = (now: number) => {
    this.raf = 0; const gap = now - this.last, dt = Math.min(0.05, gap / 1000); this.last = now
    let busy = this.dirty; this.dirty = false
    this.top = Math.max(0, scrollY - (this.H - innerHeight) / 2)
    this.canvas.style.transform = `translate3d(0,${this.top}px,0)`; this.cam.position.y = -(this.top + this.H / 2); this.cam.position.x = 0
    this.key.target.position.set(0, this.cam.position.y, 0); this.key.position.set(-620, this.cam.position.y + 1250, 1050)

    busy = this.drawPlane(now, dt) || busy
    for (const g of [...this.goods.values()]) busy = this.drawGood(g, now, dt) || busy
    busy = this.drawMap(now, dt) || busy
    busy = this.drawStacks(now) || busy
    this.gl.render(this.scene, this.cam); this.pins()

    // step the quality down if this computer cannot keep up
    const was = this.pace.level; this.pace.frame(gap, busy)
    if (this.pace.level !== was) { if (was === FULL && this.gl.getPixelRatio() > 1) { this.resize(); busy = true } if (this.pace.level >= NO_SHADOWS) this.key.castShadow = false }
    if (this.pace.level === TOO_SLOW && this.onTooSlow && this.phase !== 'off' && ![...this.goods.values()].some(g => g.drag)) return this.stop()
    if (busy) this.wake()
  }

  /** Not called during a take-off or a drag, because the page waits for those to end. */
  private stop() {
    this.over = true; this.gl.forceContextLoss(); this.gl.dispose()
    for (const el of document.querySelectorAll<HTMLElement>('[data-pin]')) el.style.transform = el.style.visibility = ''
    this.onTooSlow?.()
  }

  private drawPlane(now: number, dt: number) {
    if (this.phase === 'gone') return false
    const t = (now - this.pt) / 1000, b = this.base, p: Pose = { ...b }, off = this.W / 2 + b.s * (LENGTH / 2 + 1.6)
    let busy = this.phase !== 'stand', wantOpen = this.phase === 'stand' ? 1 : 0, wantTilt = this.phase === 'stand' && this.spec.plane ? -clamp(this.spec.plane.balance, -2.5, 2.5) * 0.034 : 0
    if (this.phase === 'in') { const k = clamp(t / 1.05, 0, 1); p.x = lerp(-off, b.x, outCubic(k)); p.rz = -0.022 * Math.sin(Math.PI * span(0.55, 1, k)); if (k === 1) { this.phase = 'stand'; this.pt = now } }
    if (this.phase === 'away') { const k = clamp(t / 0.42, 0, 1); p.x = lerp(b.x, off, k * k); if (k === 1) this.leave(now) }
    if (this.phase === 'shrink') { const k = inOut(clamp(t / 0.5, 0, 1)), h = this.mapPoint(); p.x = lerp(b.x, h.x, k); p.y = lerp(b.y, h.y, k); p.z = lerp(0, 60, k); p.s = lerp(b.s, 1.2, k); p.rx = lerp(LIFT, 0.9, k); if (t >= 0.5) this.leave(now) }
    if (this.phase === 'off') {
      const run = Math.max(0, t - 0.5), climb = Math.max(0, t - 1.32), W = this.W
      p.x = b.x + 0.5 * W * 0.62 * run * run; p.rz = 0.27 * span(1.2, 1.75, t); p.y = b.y + 0.5 * W * 0.95 * climb * climb; p.z = 240 * span(0.4, 0.95, t)
      if (p.x - b.s * 5 > W / 2 + 40 || t > 2.7) { this.leave(now); const d = this.offDone; this.offDone = null; d?.() }
    }
    const o = this.open, tl = this.tilt; this.open = this.near(o, wantOpen, wantOpen ? 6 : 9, dt); this.tilt = this.near(tl, wantTilt, 5, dt); busy = busy || o !== this.open || tl !== this.tilt
    p.rz += this.tilt; this.pose = p
    const g = this.plane.group; g.position.set(p.x, p.y, p.z); g.rotation.set(p.rx, p.ry, p.rz); g.scale.setScalar(p.s); this.plane.nose.rotation.z = this.open * 1.72; g.updateMatrixWorld()
    this.plane.plate.visible = this.dropBay !== null; if (this.dropBay !== null) this.plane.plate.position.set(bayX(this.dropBay), DECK + 0.02, 0.02)
    this.floor.position.set(this.phase === 'off' ? b.x + this.W * 0.2 : p.x, b.y, 0); this.floor.rotation.set(LIFT, 0, 0); this.floor.scale.set(b.s * 34, 1, b.s * 9); this.floor.visible = this.phase !== 'shrink' && this.plane.group.visible
    return busy
  }
  private leave(now: number) {
    const old = this.flight
    for (const g of [...this.goods.values()]) if ('bay' in g.where && g.where.flight === old && (!this.spec.plane || this.spec.plane.flight !== old)) this.drop(g)
    if (this.spec.plane && this.spec.plane.flight !== old) { this.enter(this.spec.plane.flight, now); for (const g of this.goods.values()) if ('bay' in g.where) g.from = null } else { this.phase = 'gone'; this.plane.group.visible = this.floor.visible = false }
  }
  private drop(g: Good) { this.scene.remove(g.obj); (g.mesh.material as THREE.Material).dispose(); this.goods.delete(g.key) }

  private drawGood(g: Good, now: number, dt: number) {
    const inPlane = 'bay' in g.where
    g.obj.visible = !(inPlane && ('flight' in g.where && g.where.flight !== this.flight || this.phase === 'gone'))
    // Cargo hidden on a departed plane cannot finish a visible exit animation.
    if (!g.obj.visible) { if (g.dying) this.drop(g); return false }
    let busy = false, to = this.target(g), p = to
    if (g.dying) to = { ...g.cur, s: 0.001 }
    if (g.drag) {
      const s = this.base.s * 1.15, k = 1 - Math.exp(-20 * dt), x = this.pointer.x - this.W / 2, y = -(this.pointer.y + scrollY) - s * 0.5
      p = { x: lerp(g.cur.x, x, k), y: lerp(g.cur.y, y, k), z: lerp(g.cur.z, 160, k), s: lerp(g.cur.s, s, k), rx: LIFT, ry: 0, rz: clamp((g.cur.x - x) * 0.004, -0.3, 0.3) }; busy = true
    } else if (g.from) {
      // The frame timestamp can precede sync(), even with a 1 ms duration.
      const raw = this.calm ? 1 : clamp((now - g.t0) / g.dur, 0, 1), k = g.dying ? raw : inOut(raw), f = g.from
      p = { x: lerp(f.x, to.x, k), y: lerp(f.y, to.y, k), z: lerp(f.z, to.z, k), s: lerp(f.s, to.s, k), rx: lerp(f.rx, to.rx, k), ry: lerp(f.ry, to.ry, k), rz: lerp(f.rz, to.rz, k) }
      if (g.loading && inPlane) {
        // rise to deck height first, then roll in through the nose
        const d = new THREE.Vector3(X1 + 0.9, DECK + 0.03, 0.02).applyMatrix4(this.plane.group.matrixWorld), a = clamp(raw / 0.42, 0, 1), c = clamp((raw - 0.34) / 0.66, 0, 1), up = inOut(a), roll = outCubic(c)
        p.x = lerp(lerp(f.x, d.x, up), to.x, roll); p.y = lerp(lerp(f.y, d.y, up), to.y, roll) + Math.sin(Math.PI * a) * to.s * 0.25; p.z = lerp(lerp(f.z, 70, up), to.z, span(0, 0.5, c)); p.s = lerp(f.s, to.s, up); p.rz = 0.16 * Math.sin(Math.PI * c) + to.rz
      } else if (!g.dying && raw < 1) p.y += Math.sin(Math.PI * raw) * Math.min(60, Math.hypot(to.x - f.x, to.y - f.y) * 0.16)
      if (raw === 1) { g.from = null; g.loading = false; if (g.dying) { this.drop(g); return true } }
      busy = true
    }
    g.cur = p
    const h = this.near(g.hover, g.hot || g.drag ? 1 : 0, 14, dt); busy = busy || h !== g.hover; g.hover = h
    if (g.vspin) {
      // Integrate the decaying velocity over the frame, regardless of refresh rate.
      const speed = g.vspin, next = speed * Math.exp(-3.2 * dt)
      g.vspin = Math.abs(next) > 0.03 ? next : 0
      if (!g.hot) g.spin += (speed - g.vspin) / 3.2
      busy = true
    }
    const age = this.near(g.age.value, 'el' in g.where && g.where.el.dataset.ages !== undefined ? this.spec.age : 0, 12, dt); busy = busy || age !== g.age.value; g.age.value = age
    g.obj.position.set(p.x, p.y + h * p.s * 0.07, p.z); g.obj.rotation.set(p.rx, p.ry, p.rz); g.obj.scale.setScalar(Math.max(0.001, p.s * (1 + h * 0.06)))
    g.mesh.rotation.y = -0.35 + g.spin + h * 0.35
    g.mesh.castShadow = inPlane || g.drag
    g.blob.visible = !inPlane && !g.drag && !g.dying; g.blob.position.y = 0.01 - h * 0.065
    return busy
  }

  private mapPoint() { const el = document.querySelector('[data-map]'); if (el) this.placeMap(el); const g = this.world.group; g.updateMatrixWorld(); return cityPoint({ lon: 58.28, lat: 23.59 }).applyMatrix4(g.matrixWorld) }
  private placeMap(el: Element) { const r = this.rect(el), s = Math.min(r.w / (MAP_W * 1.0), r.h / (MAP_H * 0.93)); this.mapPose = { ...zero(), x: r.x, y: r.mid - s * 2, z: -20, s, rx: -0.5 }; const g = this.world.group; g.position.set(this.mapPose.x, this.mapPose.y, this.mapPose.z); g.rotation.x = -0.5; g.scale.setScalar(s) }
  private drawMap(now: number, dt: number) {
    const g = this.world.group, el = document.querySelector('[data-map]'), m = this.spec.map
    if (!el || !m) { const was = g.visible; g.visible = false; return was }
    this.placeMap(el); g.visible = true
    const k = this.calm ? 1 : clamp((now - this.mapT - 120) / 760, 0, 1), e = outCubic(k); let busy = k < 1
    g.rotation.x = lerp(-1.25, -0.5, e); g.scale.setScalar(this.mapPose.s * lerp(0.82, 1, e)); g.position.y = this.mapPose.y - (1 - e) * 120; if (k === 0) g.visible = false
    for (const l of this.world.lanes) { const a = this.atNow[l.flight.id] ?? 0, n = this.near(a, m.at[l.flight.id] ?? 0, 13, dt); if (n !== a) busy = true; this.atNow[l.flight.id] = n }
    this.world.show(this.atNow, m.picked, m.detour)
    return busy
  }

  private tint = new THREE.Color(); private m4 = new THREE.Matrix4()
  private drawStacks(now: number) {
    const el = document.querySelector('[data-stacks]'), sp = this.spec.stacks, g = this.stacks
    if (!el || !sp) { const was = g.visible; g.visible = false; return was }
    const r = this.rect(el), s = r.w / 14; g.visible = true; g.position.set(r.x, r.bottom + s * 0.22, 0); g.scale.setScalar(s); g.rotation.set(0.16, 0, 0)
    const lift = Math.min(1, r.h / s / 8.4), t = now - this.stackT; let busy = false
    this.slots.forEach((b, i) => {
      const wait = 120 + b.night * 26 + b.level * 30, k = this.calm ? 1 : clamp((t - wait) / 460, 0, 1); if (k < 1) busy = true
      const fall = (1 - (k < 0.78 ? (k / 0.78) ** 2 : 1 - 0.035 * Math.sin(((k - 0.78) / 0.22) * Math.PI))) * 5.5, picked = sp.night === b.night
      this.m4.makeScale(1, lift, 1); this.m4.setPosition(b.night - 6.5, (0.18 + b.level * 0.39) * lift + fall, picked ? 0.35 : 0); if (k === 0) this.m4.makeScale(0, 0, 0)
      this.boxes.setMatrixAt(i, this.m4)
      const on = sp.family ? b.family === sp.family : true, night = sp.night === null || picked
      this.boxes.setColorAt(i, this.tint.set(on ? (night ? COLOURS[b.family] : DIM[b.family]) : night && sp.night !== null ? '#a8788a' : '#7a4458'))
    })
    this.boxes.instanceMatrix.needsUpdate = true; this.boxes.instanceColor!.needsUpdate = true
    return busy
  }

  /** Keeps HTML labels on their places on the map. */
  private pins() {
    if (!this.spec.map) return // the page is ahead of the stage while a plane flies off
    for (const el of document.querySelectorAll<HTMLElement>('[data-pin]')) {
      const host = el.offsetParent; if (!host) continue
      const l = this.world.lanes.find(l => l.flight.id === el.dataset.pin), v = (l ? cityPoint(l.flight) : cityPoint({ lon: 58.28, lat: 23.59 })).applyMatrix4(this.world.group.matrixWorld).project(this.cam), r = host.getBoundingClientRect()
      const x = (v.x * 0.5 + 0.5) * this.W - r.left, y = (0.5 - v.y * 0.5) * this.H + this.top - scrollY - r.top
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; el.style.visibility = 'visible'
    }
  }

  /** Builds and draws everything once behind the loading screen, in slices, so the first touch is smooth. */
  async warm(kinds: readonly Kind[]) {
    const rest = () => { this.pace.rest(); return new Promise(r => setTimeout(r)) }, tmp: THREE.Object3D[] = []
    for (const k of kinds) { goodsGeometry(k); await rest() }
    // a full-size rehearsal of every scene, because graphics cards finish their work only when something is really drawn
    const { plane, world, stacks, floor, cam } = this, px = new Uint8Array(4), gl = this.gl.getContext(), y = -this.H / 2
    cam.position.set(0, y, cam.position.z); this.key.target.position.set(0, y, 0); this.key.position.set(-620, y + 1250, 1050)
    for (const k of kinds) { const g = new THREE.Group(), m = new THREE.Mesh(goodsGeometry(k), painted({ value: 0.5 }, DROOP[k])); m.castShadow = m.receiveShadow = true; g.add(m, new THREE.Mesh(blobGeo, blobMat)); g.scale.setScalar(120); g.position.set((tmp.length - 3.5) * 120, y, 30); tmp.push(g); this.scene.add(g) }
    plane.group.position.set(0, y - 100, 0); plane.group.scale.setScalar(this.W / LENGTH / 1.5); floor.position.set(0, y - 100, 0); floor.scale.set(this.W, 1, 400); floor.rotation.x = LIFT; plane.plate.visible = true
    world.group.position.set(0, y, -20); world.group.rotation.x = -0.5; world.group.scale.setScalar(this.W / MAP_W); stacks.position.set(0, y - 200, 0); stacks.scale.setScalar(this.W / 14)
    this.slots.forEach((b, i) => this.boxes.setMatrixAt(i, this.m4.makeTranslation(b.night - 6.5, b.level * 0.39, 0))); this.boxes.instanceMatrix.needsUpdate = true
    const at = Object.fromEntries(world.lanes.map(l => [l.flight.id, 0.5])), show = (o: THREE.Object3D[]) => { for (const x of [plane.group, floor, world.group, stacks, ...tmp]) x.visible = o.includes(x) }
    for (const [set, detour] of [[[plane.group, floor, ...tmp], false], [[world.group], false], [[world.group], true], [[stacks], false], [tmp, false]] as [THREE.Object3D[], boolean][]) {
      world.show(at, world.lanes[0].flight.id, detour); show(set); await this.gl.compileAsync(this.scene, cam); this.gl.render(this.scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); await rest()
    }
    for (const t of tmp) { this.scene.remove(t); ((t.children[0] as THREE.Mesh).material as THREE.Material).dispose() }
    show([]); plane.plate.visible = false; if (this.phase !== 'gone') plane.group.visible = floor.visible = true
    this.dirty = true
  }
  /** The first arrival waits for the loading screen to lift. */
  replay() { if (this.spec.plane && this.phase !== 'off') { this.enter(this.spec.plane.flight, performance.now()) } this.mapT = this.stackT = performance.now(); this.pace.restart(); this.wake() }
}

export const COLOURS: Record<Family, string> = { Fruit: '#ffb41f', Fish: '#ff5c8a', Flowers: '#fff3ea', Medicine: '#3fa27f' }
const DIM: Record<Family, string> = { Fruit: '#a8712a', Fish: '#a03c5e', Flowers: '#b59a9b', Medicine: '#2f6f59' }

const blobGeo = new THREE.PlaneGeometry(1.35, 0.8).rotateX(-Math.PI / 2)
const blobMat = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 4, 32, 32, 32)
  g.addColorStop(0, 'rgba(43,15,26,.42)'); g.addColorStop(0.5, 'rgba(43,15,26,.2)'); g.addColorStop(1, 'rgba(43,15,26,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })
})()
