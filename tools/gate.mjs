// The pass and fail rules of the site walk, kept away from the browser so they can be tested without one.
export const EXIT = { pass: 0, failed: 1, selection: 2, benchmarkOnly: 3 }

/** Picks flows by their exact names. Every name given has to exist. */
export function choose(names, wanted) {
  const unknown = wanted.filter(w => !names.includes(w))
  if (unknown.length) return { chosen: [], error: `There is no flow called ${unknown.map(w => JSON.stringify(w)).join(', ')}. Nothing was run.\nAvailable flows:\n${names.map(n => `  ${n}`).join('\n')}` }
  const chosen = names.filter(n => !wanted.length || wanted.includes(n))
  return chosen.length ? { chosen, error: '' } : { chosen, error: 'There are no flows to run.' }
}

/** Runs the chosen flows a few at a time, then the benchmarks alone, one after another, so nothing else slows them down.
    `within` surrounds each of them, also one that is given up, so what a flow opened can be closed before the next one starts.
    A flow gets `ok(name, value, extra)`, a benchmark gets `measure(name, value)`: a measurement is never counted as a check. */
export async function run(flows, chosen, { benchmarks = [], lanes = 7, timeout = 240_000, log = console.log, within = go => go() } = {}) {
  const records = chosen.map(name => ({ name, benchmark: benchmarks.includes(name), started: false, completed: false, error: '', passed: 0, failed: 0, measured: 0 }))
  const one = async r => {
    r.started = true
    const ok = (name, value, extra = '') => {
      const waits = typeof value?.then === 'function' // a promise is always truthy, so a forgotten await would pass whatever happened
      const good = !!value && !waits; r[good ? 'passed' : 'failed']++; log(good ? 'ok  ' : 'FAIL', `${r.name}: ${name}`, waits ? 'the check was not awaited' : extra)
    }
    const measure = (name, value) => { r.measured++; log('time', `${r.name}: ${name}`, value) }
    let timer
    try {
      await within(() => Promise.race([flows[r.name](r.benchmark ? measure : ok), new Promise((_, no) => { timer = setTimeout(() => no(new Error(`not finished after ${timeout / 1000} s`)), timeout) })]))
      r.completed = true
    } catch (e) { r.error = String(e?.message ?? e).slice(0, 300) || 'stopped without a message'; log('STOP', `${r.name}: ${r.error}`) } finally { clearTimeout(timer) }
  }
  const work = async (queue, n) => { const lane = async () => { while (queue.length) await one(queue.shift()) }; await Promise.all(Array.from({ length: Math.max(1, Math.min(n, queue.length)) }, lane)) }
  await work(records.filter(r => !r.benchmark), lanes); await work(records.filter(r => r.benchmark), 1)
  return records
}

/** Flows and checks are counted apart, and benchmarks apart from both. It passes only if every chosen flow reached its end, made a check, and no check failed.
    Benchmarks alone never pass: they say nothing about whether the site works. */
export function summarise(records, available = records.length) {
  const flows = records.filter(r => !r.benchmark), benches = records.filter(r => r.benchmark), n = (list, f) => list.filter(f).length, sum = k => records.reduce((a, r) => a + r[k], 0)
  const made = r => (r.benchmark ? r.measured : r.passed + r.failed), bad = r => !r.completed || r.failed > 0 || !made(r)
  const t = { available, selected: flows.length, started: n(flows, r => r.started), completed: n(flows, r => r.completed), failed: n(flows, bad), passedChecks: sum('passed'), failedChecks: sum('failed'), benchmarks: benches.length, failedBenchmarks: n(benches, bad), measurements: sum('measured') }
  const why = records.filter(bad).map(r => `  ${r.name}: ${!r.started ? 'never started' : r.error ? `stopped, ${r.error.split('\n')[0]}` : !r.completed ? 'did not finish' : r.failed ? `${r.failed} of ${made(r)} checks failed` : `finished without ${r.benchmark ? 'measuring' : 'checking'} anything`}`)
  if (!records.length) why.push('  nothing was selected')
  const only = !flows.length && benches.length > 0, pass = !why.length && !only && t.passedChecks > 0, many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
  return { ...t, pass, benchmarkOnly: only, code: why.length ? EXIT.failed : only ? EXIT.benchmarkOnly : pass ? EXIT.pass : EXIT.failed, text: [
    `Flows: ${t.selected} of ${t.available} selected, ${t.started} started, ${t.completed} completed, ${t.failed} failed`,
    `Checks: ${t.passedChecks + t.failedChecks} made, ${t.passedChecks} passed, ${t.failedChecks} failed`,
    `Benchmarks: ${benches.length} selected, ${t.failedBenchmarks} failed, ${many(t.measurements, 'measurement')}`,
    why.length ? `NOT PASSED:\n${why.join('\n')}` : only ? `BENCHMARK ONLY: ${many(t.measurements, 'measurement')}, no checks. This does not show that the site works.` : `PASSED: ${many(t.passedChecks, 'check')} in ${many(t.completed, 'flow')}`,
  ].join('\n') }
}
