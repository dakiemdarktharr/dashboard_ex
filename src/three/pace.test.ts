import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FEWER_PIXELS, FULL, NO_SHADOWS, Pace, TOO_SLOW } from './pace.ts'
/** An animation of `n` frames, then sleep. The first frame comes after `slept` ms. */
const move = (p: Pace, gap: number, n: number, slept = 5000) => { p.frame(slept, true); for (let i = 1; i <= n; i++) p.frame(gap, i < n) }
const levels = (gap: number, n: number) => { const p = new Pace(), seen = [p.level]; p.frame(0, true); for (let i = 0; i < n; i++) { p.frame(gap, true); if (p.level !== seen.at(-1)) seen.push(p.level) } return seen }

test('frames of 200 ms and more step the quality down, then give up on 3D', () => { for (const gap of [200.1, 300, 600, 2500]) assert.deepEqual(levels(gap, 25), [FULL, FEWER_PIXELS, NO_SHADOWS, TOO_SLOW], `${gap} ms`) })
test('a very slow computer that draws only a few frames in each move is found out too', () => { const p = new Pace(); for (let i = 0; i < 4; i++) move(p, 600, 3); assert.ok(p.level >= FEWER_PIXELS); for (let i = 0; i < 6; i++) move(p, 600, 3); assert.equal(p.level, TOO_SLOW) })
test('the first frame after sleep never counts, however short or long the sleep', () => { for (const slept of [40, 199, 200, 1000, 3.6e6]) { const p = new Pace(); for (let i = 0; i < 500; i++) move(p, 16, 2, slept); assert.equal(p.level, FULL, `${slept} ms`) } })
test('time in a hidden tab does not count', () => { const p = new Pace(); move(p, 16, 60); p.frame(0, true); for (let i = 0; i < 50; i++) { p.rest(); p.frame(60_000, true) } assert.equal(p.level, FULL) })
test('a fast computer keeps full quality, also with a hiccup now and then', () => { assert.deepEqual(levels(16.7, 5000), [FULL]); const p = new Pace(); p.frame(0, true); for (let i = 0; i < 3000; i++) p.frame(i % 100 ? 16.7 : 900, true); assert.equal(p.level, FULL) })
test('slow but usable 3D stays 3D', () => { for (const gap of [40, 100, 190]) assert.deepEqual(levels(gap, 2000), [FULL, FEWER_PIXELS, NO_SHADOWS], `${gap} ms`) })
test('judging afresh keeps the lighter drawing', () => { const p = new Pace(); p.frame(0, true); while (p.level === FULL) p.frame(300, true); p.restart(); assert.equal(p.level, FEWER_PIXELS); move(p, 16, 500); assert.equal(p.level, FEWER_PIXELS) })
