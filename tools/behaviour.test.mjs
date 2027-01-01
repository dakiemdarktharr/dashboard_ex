// Runs the real command, with a fake browser behind it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
const cli = (args, env = {}) => { const r = spawnSync(process.execPath, ['--import', './tools/fake-browser.mjs', 'tools/behaviour.mjs', ...args], { cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CHROME: 'unused', FAKE_PAGES: '', OUT: '', ...env } }); return { code: r.status, all: r.stdout + r.stderr } }
const FLOWS = ['shift', 'loading', 'navigation', 'keyboard', 'history', 'storage', 'calm', 'flat', 'slow', 'touch'], NAMES = [...FLOWS, 'speed']
const refused = (r, name) => {
  assert.equal(r.code, 2, r.all); assert.doesNotMatch(r.all, /BROWSER LAUNCHED/); assert.doesNotMatch(r.all, /all passed|PASSED/)
  assert.ok(r.all.includes(JSON.stringify(name)), r.all); for (const n of NAMES) assert.ok(r.all.includes(`  ${n}`), `${n} is listed`)
}

test('a mistyped name is refused before the browser opens, and the real names are listed', () => refused(cli(['keybord']), 'keybord'))
test('one wrong name among right ones refuses the whole run', () => { const r = cli(['storage', 'keybord', 'flat']); refused(r, 'keybord'); assert.ok(!r.all.includes('"storage"')) })
test('a wrong name beside the benchmark is refused too', () => refused(cli(['speed', 'sped']), 'sped'))
test('names are exact: a part of one, another case or nothing at all is refused', () => { for (const n of ['key', 'Keyboard', '']) refused(cli([n]), n) })
test('the benchmark alone is reported as a benchmark and never as a pass', () => {
  const r = cli(['speed'], { FAKE_PAGES: '1' }); assert.equal(r.code, 3, r.all); assert.match(r.all, /Flows: 0 of 10 selected/); assert.match(r.all, /Checks: 0 made/); assert.match(r.all, /BENCHMARK ONLY: 4 measurements, no checks/); assert.doesNotMatch(r.all, /PASSED|all passed/)
})
test('one late frame gives no interval and cannot count as a speed measurement', () => {
  const r = cli(['speed'], { FAKE_PAGES: 'no-interval' })
  assert.equal(r.code, 1, r.all)
  assert.match(r.all, /Benchmarks: 1 selected, 1 failed, 0 measurements/)
  assert.doesNotMatch(r.all, /NaN|Infinity/)
})
test('a benchmark that breaks is a failure', () => { const r = cli(['speed']); assert.equal(r.code, 1, r.all); assert.match(r.all, /NOT PASSED:\n {2}speed: stopped/) })
test('an error before the first check fails the run', () => {
  const r = cli(['keyboard']); assert.equal(r.code, 1, r.all); assert.match(r.all, /Flows: 1 of 10 selected, 1 started, 0 completed, 1 failed/); assert.match(r.all, /Checks: 0 made, 0 passed, 0 failed/); assert.match(r.all, /NOT PASSED:\n {2}keyboard: stopped, the fake browser opens no pages/)
})
test('without a name every flow is started and accounted for, and the benchmark runs last', () => {
  const r = cli([]); assert.equal(r.code, 1, r.all); assert.match(r.all, /Flows: 10 of 10 selected, 10 started, 0 completed, 10 failed/); assert.match(r.all, /Benchmarks: 1 selected, 1 failed/); for (const n of NAMES) assert.ok(r.all.includes(`STOP ${n}: `), n); assert.match(r.all, /STOP speed: .*\n(?!STOP)/)
})
test('every flow has a browser of its own, and every browser is closed', () => { const r = cli([]), n = w => r.all.split(w).length - 1; assert.equal(n('BROWSER LAUNCHED'), NAMES.length, r.all); assert.equal(n('BROWSER CLOSED'), NAMES.length, r.all) })
test('a benchmark that breaks while it measures still ends with the summary', () => { const r = cli(['speed'], { FAKE_PAGES: 'stuck' }); assert.equal(r.code, 1, r.all); assert.match(r.all, /Benchmarks: 1 selected, 1 failed/); assert.match(r.all, /NOT PASSED:\n {2}speed: stopped, the click never happened/) })

test('the launcher chooses the newest installed Chromium by revision number', async t => {
  const { chromium } = await import('playwright-core'), { launch } = await import('./shot.mjs')
  const { mkdirSync, mkdtempSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os')
  const dir = mkdtempSync(tmpdir() + '/mayfly-')
  for (const name of ['chromium-1255', 'chromium-999', 'chromium_headless_shell-1300']) mkdirSync(dir + '/ms-playwright/' + name, { recursive: true })
  t.mock.method(chromium, 'launch', opts => opts.executablePath)
  const { CHROME, LOCALAPPDATA } = process.env
  try {
    process.env.LOCALAPPDATA = dir; process.env.CHROME = ''
    assert.equal(await launch(), dir + '/ms-playwright/chromium-1255/chrome-win64/chrome.exe')
  } finally {
    for (const [key, value] of Object.entries({ CHROME, LOCALAPPDATA })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value
    }
    rmSync(dir, { recursive: true })
  }
})

// The hosting settings: files with a fingerprint in their name never change, the page itself always has to be asked for again.
test('only the fingerprinted files are kept by the browser', () => {
  const kept = JSON.parse(readFileSync(`${root}/vercel.json`, 'utf8')).headers.filter(h => h.headers.some(x => x.key === 'Cache-Control'))
  assert.deepEqual(kept.map(h => [h.source, h.headers.find(x => x.key === 'Cache-Control').value]), [['/assets/(.*)', 'public, max-age=31536000, immutable']])
})
