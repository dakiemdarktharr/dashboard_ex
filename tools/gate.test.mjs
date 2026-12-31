import { test } from 'node:test'
import assert from 'node:assert/strict'
import { choose, run, summarise } from './gate.mjs'
const NAMES = ['shift', 'keyboard', 'speed'], good = async ok => { ok('one', true); ok('two', 1) }, speed = async measure => { measure('to map', '60 fps') }
const go = async (flows, o = {}) => { const lines = [], records = await run(flows, o.chosen ?? Object.keys(flows), { benchmarks: ['speed'], log: (...a) => lines.push(a.join(' ')), ...o }); return { ...summarise(records, Object.keys(flows).filter(k => k !== 'speed').length), log: lines.join('\n') } }

test('choosing: nothing means all, and names are matched exactly', () => { assert.deepEqual(choose(NAMES, []), { chosen: NAMES, error: '' }); assert.deepEqual(choose(NAMES, ['speed', 'shift']).chosen, ['shift', 'speed']) })
test('choosing: a typo, a mix, a part of a name, an empty name and an empty list are all errors', () => {
  for (const w of [['shfit'], ['shift', 'shfit'], ['shfit', 'shift'], ['speed', 'shfit'], ['key'], ['']]) { const r = choose(NAMES, w); assert.deepEqual(r.chosen, [], w.join()); for (const n of NAMES) assert.ok(r.error.includes(n)) }
  assert.match(choose([], []).error, /no flows/)
})
test('a good run passes with exact counts, and measurements are not counted as checks', async () => {
  const r = await go({ a: good, b: good, speed }); assert.equal(r.pass, true); assert.equal(r.code, 0)
  assert.equal(r.text, 'Flows: 2 of 2 selected, 2 started, 2 completed, 0 failed\nChecks: 4 made, 4 passed, 0 failed\nBenchmarks: 1 selected, 0 failed, 1 measurement\nPASSED: 4 checks in 2 flows')
})
test('a benchmark alone has its own result, which is not a pass', async () => { const r = await go({ a: good, speed }, { chosen: ['speed'] }); assert.equal(r.pass, false); assert.equal(r.benchmarkOnly, true); assert.equal(r.code, 3); assert.match(r.text, /Flows: 0 of 1 selected/); assert.match(r.text, /BENCHMARK ONLY: 1 measurement, no checks/); assert.doesNotMatch(r.text, /PASSED/) })
test('a benchmark that measures nothing or breaks fails, also beside good flows', async () => { for (const s of [async () => {}, async () => { throw new Error('gone') }]) { assert.equal((await go({ speed: s })).code, 1); assert.equal((await go({ a: good, speed: s })).code, 1) } })
test('benchmarks wait until every flow has finished', async () => { let busy = 0, seen = -1; const slow = async ok => { busy++; await new Promise(r => setTimeout(r, 10)); busy--; ok('x', true) }; await go({ a: slow, b: slow, speed: async m => { seen = busy; m('x', 1) } }); assert.equal(seen, 0) })
test('a failed check fails the run and is named', async () => {
  const r = await go({ a: good, b: async ok => { ok('fine', true); ok('level', false, '2 t') } }); assert.equal(r.code, 1); assert.deepEqual([r.completed, r.failed, r.passedChecks, r.failedChecks], [2, 1, 3, 1]); assert.match(r.log, /FAIL b: level 2 t/); assert.match(r.text, /NOT PASSED:\n {2}b: 1 of 2 checks failed/)
})
test('an error before the first check fails the run', async () => { const r = await go({ a: async () => { throw new Error('no page') } }); assert.equal(r.code, 1); assert.deepEqual([r.started, r.completed, r.failed, r.passedChecks, r.failedChecks], [1, 0, 1, 0, 0]); assert.match(r.text, /a: stopped, no page/) })
test('an error is not counted as a check', async () => { const r = await go({ a: good, b: async ok => { ok('one', true); throw new Error('lost') } }); assert.equal(r.code, 1); assert.deepEqual([r.completed, r.failed, r.passedChecks, r.failedChecks], [1, 1, 3, 0]) })
test('checking nothing is not passing, alone or beside a good flow', async () => { assert.equal((await go({ a: async () => {} })).code, 1); const r = await go({ a: async () => {}, b: good }); assert.equal(r.code, 1); assert.match(r.text, /a: finished without checking anything/); assert.equal(summarise([]).code, 1) })
test('a flow that never ends or never starts fails the run', async () => {
  const r = await go({ a: ok => { ok('one', true); return new Promise(() => {}) }, b: good }, { timeout: 30 }); assert.equal(r.code, 1); assert.equal(r.completed, 1); assert.match(r.text, /a: stopped, not finished after 0.03 s/)
  const never = summarise([{ name: 'a', benchmark: false, started: false, completed: false, error: '', passed: 0, failed: 0, measured: 0 }]); assert.equal(never.code, 1); assert.match(never.text, /a: never started/)
})
test('a check that was not awaited is a failure', async () => { const r = await go({ a: async ok => { ok('forgot', Promise.resolve(false)) } }); assert.equal(r.failedChecks, 1); assert.equal(r.code, 1); assert.match(r.log, /not awaited/) })
test('what surrounds a flow is closed before the next one starts, also when the flow never ends or breaks', async () => {
  const seen = [], within = async go => { seen.push('open'); try { return await go() } finally { seen.push('close') } }, r = await go({ a: () => new Promise(() => {}), b: async () => { throw new Error('gone') }, c: good }, { timeout: 30, lanes: 1, within })
  assert.deepEqual(seen, ['open', 'close', 'open', 'close', 'open', 'close']); assert.deepEqual([r.completed, r.failed, r.code], [1, 2, 1])
})
test('a flow whose surroundings cannot be opened fails, and the next one still runs', async () => { let n = 0; const r = await go({ a: good, b: good }, { lanes: 1, within: go => { if (!n++) throw new Error('no browser'); return go() } }); assert.equal(r.code, 1); assert.deepEqual([r.completed, r.failed], [1, 1]); assert.match(r.text, /a: stopped, no browser/) })
