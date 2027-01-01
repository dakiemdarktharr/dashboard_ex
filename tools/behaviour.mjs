// node tools/behaviour.mjs [flow]...  walks the site like a person would and counts what was checked. Needs the site running (URL_BASE to change the address, LANES for how many flows run at once).
// Exit code: 0 passed, 1 not passed, 2 nothing was run because a name is wrong, 3 only the speed benchmark was run, which checks nothing.
import { AsyncLocalStorage } from 'node:async_hooks'
import { choose, EXIT, run, summarise } from './gate.mjs'
import { launch } from './shot.mjs'
const base = process.env.URL_BASE || 'http://localhost:5190/', out = process.env.OUT, browser = new AsyncLocalStorage()
const open = async (opts, path = '', wait = 4600) => { const p = await (await browser.getStore().newContext({ viewport: { width: 1440, height: 900 }, ...opts })).newPage(); p.bad = []; p.on('pageerror', e => p.bad.push(e.message)); p.on('console', m => m.type() === 'error' && p.bad.push(m.text().slice(0, 200))); await p.goto(base + path); await p.waitForTimeout(wait); return p }
/** Every flow ends here: whatever the page complained about along the way fails it. */
const end = async (ok, p) => { ok('no page or console errors', !p.bad.length, p.bad.join(' | ')); await p.context().close() }
const h1 = p => p.locator('h1').innerText(), onPlane = p => p.locator('.bays .bay:not(.none)').count(), act = p => p.locator('.act .loud')
const mid = async (p, s, i = 0) => { const r = await p.locator(s).nth(i).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2] }
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem('mayfly:shift:1') ?? 'null'))
/** Clicks and says after how many milliseconds the heading reads `word`. Of every stretch in which the computer was too busy to answer, only 50 ms count, so a computer without a graphics card gets the same result. */
const until = async (p, link, word) => {
  await p.locator(link).evaluate((e, word) => e.addEventListener('click', () => { window.took = null; let ms = 0, last = performance.now(); const look = () => { const now = performance.now(); ms += Math.min(50, now - last); last = now; if (document.querySelector('h1').innerText === word) window.took = Math.round(ms); else setTimeout(look, 5) }; look() }, { once: true }), word)
  await p.locator(link).click(); return (await p.waitForFunction(() => window.took !== null && { ms: window.took }, null, { timeout: 30000 })).evaluate(r => r.ms)
}
const flows = {
  async shift(ok) { // release all six flights with a mouse, then start again
    const p = await open({}); let n = 0
    const book = async (city, kind) => {
      await p.goto(base + '#/shipments/new')
      await p.locator('.pick input').nth(kind).check()
      await p.locator('#f-tonnes').fill('3'); await p.locator('#f-city').selectOption(city)
      await p.locator('#f-from').fill('Goa'); await p.locator('#f-grower').fill('Farm')
      await p.locator('form .btn').click(); await p.locator('.info').waitFor(); await p.waitForTimeout(1600)
    }
    // Leave the page during take-off. The next shift can reuse MF-2101 for different goods.
    await book('Nairobi', 0)
    // Keep the old view until its click reads storage under the lock.
    const stale = async path => {
      const tab = await p.context().newPage()
      tab.on('pageerror', e => p.bad.push(e.message))
      tab.on('console', m => m.type() === 'error' && p.bad.push(m.text().slice(0, 200)))
      await tab.addInitScript(() => addEventListener('storage', e => e.stopImmediatePropagation()))
      await tab.goto(base + '?flat#/' + path)
      await tab.locator('.loader').waitFor({ state: 'detached' })
      return tab
    }
    const details = await stale('shipments/MF-2101'), queue = await stale('loading/MY350')
    // This draft receives all storage events, including the end of the shift.
    const live = await p.context().newPage()
    live.on('pageerror', e => p.bad.push(e.message))
    live.on('console', m => m.type() === 'error' && p.bad.push(m.text().slice(0, 200)))
    await live.goto(base + '?flat#/shipments/new')
    await live.locator('#f-from').fill('Goa'); await live.locator('#f-grower').fill('Farm')
    await live.locator('#f-city').selectOption('Nairobi')
    const form = await stale('shipments/new')
    await form.locator('#f-from').fill('Goa'); await form.locator('#f-grower').fill('Farm')
    await p.bringToFront()
    await p.locator('.info .btn').click(); await p.locator('.bay[data-load=MF-2101]').waitFor()
    await p.getByRole('button', { name: 'Release flight' }).click(); await p.waitForTimeout(300)
    await p.locator('nav a').nth(3).click(); await p.waitForTimeout(3900)
    ok('the first booking left for Nairobi', (await saved(p)).released.join() === 'MY350' && (await saved(p)).loads.at(-1).kind === 'mango')
    await p.locator('nav a').first().click(); await p.waitForTimeout(1400)
    for (let i = 0; i < 40 && n < 6; i++) { const t = (await p.locator('.act .loud').innerText()).trim(); if (t === 'See it on the map') { n = (await saved(p)).released.length; const next = await p.locator('.flights a:not(:has(.word:text-is("Released")))').count(); if (!next) break; await p.locator('.flights a:not(:has(.word:text-is("Released")))').first().click(); await p.waitForTimeout(900); continue } await p.mouse.click(...await mid(p, '.act .loud')); await p.waitForTimeout(t === 'Release flight' ? 3900 : 1000); n = (await saved(p))?.released.length ?? 0 }
    ok('all six flights released', n === 6, String(n)); if (out) await p.screenshot({ path: `${out}/end.jpg` }); await p.goto(`${base}#/loading/MY204`); await p.waitForTimeout(1200); if (out) await p.screenshot({ path: `${out}/end2.jpg` })
    await live.getByText('Every flight has left').waitFor()
    const again = p.getByRole('button', { name: 'Start a new shift' }); ok('new shift offered', await again.count() === 1); if (await again.count()) { await again.click(); await p.waitForTimeout(1800); ok('new shift starts', (await saved(p)).released.length === 0) }
    await book('Tokyo', 2)
    // Sample the rendered model, since the text and DOM can be correct while the old mesh remains.
    const colour = await p.locator('.big3d[data-key=MF-2101][data-good=tuna]').evaluate(el => new Promise(resolve => {
      const canvas = document.querySelector('canvas.stage'), box = el.getBoundingClientRect()
      const sample = document.createElement('canvas'); sample.width = sample.height = 100
      const ctx = sample.getContext('2d')
      dispatchEvent(new Event('scroll'))
      requestAnimationFrame(() => {
        const r = canvas.getBoundingClientRect(), scale = canvas.width / r.width
        ctx.drawImage(canvas, (box.left - r.left) * scale, (box.top - r.top) * scale, box.width * scale, box.height * scale, 0, 0, 100, 100)
        const pixels = ctx.getImageData(0, 0, 100, 100).data
        let blue = 0, warm = 0
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3] > 128) {
          if (pixels[i + 2] > pixels[i] + 15) blue++
          if (pixels[i] > pixels[i + 2] + 30) warm++
        }
        resolve({ blue, warm })
      })
    }))
    ok('the reused ID shows tuna instead of the previous mango', colour.blue > 100 && colour.blue > colour.warm, JSON.stringify(colour))
    const replacement = (await saved(p)).loads.at(-1)
    ok('the older tab still shows the first booking', await h1(details) === 'Mangoes' && replacement.id === 'MF-2101' && replacement.flight === 'MY204' && replacement.bay === null)
    await details.getByRole('button', { name: 'Put on the plane' }).click()
    await details.waitForTimeout(500)
    ok('placing the old booking leaves the new booking waiting and shows its details', (await saved(p)).loads.at(-1).bay === null && await h1(details) === 'Tuna', await h1(details))
    // Even an identical load and bay can belong to a different shift.
    await queue.locator('.queue [data-load=MF-2081]').click()
    await queue.waitForTimeout(500)
    ok('a queue click from the previous shift only refreshes the queue', (await saved(p)).loads.find(l => l.id === 'MF-2081').bay === null && !await queue.locator('[data-load=MF-2101]').count())
    await form.locator('form .btn').click(); await form.waitForTimeout(500)
    const retry = await form.locator('form [role=alert]').isVisible()
    ok('a stale form asks for confirmation in the new shift', retry && (await saved(p)).loads.at(-1).id === 'MF-2101')
    if (retry) {
      await form.locator('form .btn').click()
      await form.locator('.info').waitFor()
      ok('resubmitting books the preserved draft once', (await saved(p)).loads.at(-1).id === 'MF-2102')
    }
    const before = await saved(live)
    await live.locator('form .btn').click()
    await live.locator('form [role=alert], .info').waitFor()
    const alert = await live.locator('form [role=alert]').isVisible()
    ok('a draft that received the shift change still needs confirmation', alert &&
      (await live.locator('form [role=alert]').innerText()).includes('A new shift has started') &&
      JSON.stringify(await saved(live)) === JSON.stringify(before))
    if (alert) {
      // The warning can appear between the two clicks of a double click.
      await live.locator('form .btn').evaluate(button => button.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 })))
      await live.evaluate(() => navigator.locks.request('mayfly:shift:1', () => {}))
      ok('the second click of the same gesture cannot confirm a new shift',
        JSON.stringify(await saved(live)) === JSON.stringify(before))
    }
    if (alert && (await saved(live)).loads.length === before.loads.length) {
      await live.locator('form .btn').click(); await live.locator('.info').waitFor()
      const state = await saved(live), load = state.loads.at(-1)
      ok('confirmation keeps the draft and books it once in the new shift',
        state.loads.length === before.loads.length + 1 && load.flight === 'MY350' &&
        load.from === 'Goa' && load.grower === 'Farm' && load.kind === 'mango' && load.tonnes === 3)
    }
    await end(ok, p)
  },
  async loading(ok) { // one flight, step by step
    const p = await open({}, '?flat', 0); await p.addInitScript(() => { window.reached = []; const look = () => { if (document.querySelector('.loader:not(.up)')) for (const s of ['.skip', '.top', 'main']) if (!document.querySelector(s)?.closest('[inert]') && !window.reached.includes(s)) window.reached.push(s); requestAnimationFrame(look) }; look() })
    await p.goto('about:blank'); await p.goto(base); ok('loading screen comes first', await p.locator('.loader').count() === 1 && await p.locator('main[inert]').count() === 1); await p.evaluate(() => { location.hash = '#/map' }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = '#/loading/MY204' }); await p.waitForFunction(() => !document.querySelector('.loader') && !document.querySelector('main[inert]'), null, { timeout: 15000 }); ok('and gives way to the page', await h1(p) === 'Tokyo', await h1(p)); await p.waitForTimeout(1500); const reached = await p.evaluate(() => window.reached); ok('nothing under the loading screen can be reached', !reached.length, reached.join(', '))
    const w = () => p.locator('.weigh .big').innerText(), before = await w(); ok('three loads aboard, three waiting', await onPlane(p) === 3 && await p.locator('.queue .load').count() === 3)
    await p.mouse.click(...await mid(p, '.queue .load')); await p.waitForTimeout(1100); ok('a click puts cargo on', await onPlane(p) === 4 && await p.locator('.queue .load').count() === 2); ok('the weight goes up', parseFloat(await w()) > parseFloat(before), `${before} to ${await w()}`)
    await p.locator('[data-load=MF-2044].bay').click(); await p.waitForTimeout(1100); ok('a click takes it off again', await onPlane(p) === 3 && await w() === before, await w())
    for (const id of ['MF-2041', 'MF-2042']) { await p.locator(`[data-load=${id}].bay`).click(); await p.waitForTimeout(1100) } ok('a plane that is not level cannot be released', await p.getByRole('button', { name: 'Release flight' }).count() === 0 && /heavy/.test(await p.locator('.act h2').innerText()), await p.locator('.act h2').innerText())
    await act(p).click(); await p.waitForTimeout(1500); ok('the site can load it', /Ready to go/.test(await p.locator('.act h2').innerText()) && await onPlane(p) === 6, await p.locator('.act h2').innerText())
    await p.getByRole('button', { name: 'Release flight' }).click(); await p.waitForFunction(() => JSON.parse(localStorage.getItem('mayfly:shift:1')).released.length === 1, null, { timeout: 15000 }); await p.waitForFunction(() => document.querySelector('h1').innerText === 'Singapore', null, { timeout: 15000 }); ok('release sends the flight and brings the next', (await saved(p)).released[0] === 'MY204'); ok('departures say released', /Released/.test(await p.locator('.flights a').first().innerText())); await end(ok, p)
    // the loading screen waits four seconds at most: here the 3D needs longer, and what it draws to warm up must not be seen
    // Release Nairobi while Tokyo is still leaving. Inspect the cutaway itself,
    // since the departure record and HTML can already show the right flight.
    const fast = await open({}, '#/loading/MY204')
    await fast.mouse.click(...await mid(fast, '.flights a', 4))
    await fast.locator('h1', { hasText: 'Nairobi' }).waitFor()
    await fast.mouse.click(...await mid(fast, '.act .loud'))
    await fast.locator('.g-loading.flying').waitFor()
    const cargo = await fast.locator('[data-bay="2"]').evaluate(el => new Promise(resolve => {
      const canvas = document.querySelector('canvas.stage'), box = el.getBoundingClientRect()
      const sample = document.createElement('canvas'); sample.width = 200; sample.height = 100
      const ctx = sample.getContext('2d')
      dispatchEvent(new Event('scroll'))
      requestAnimationFrame(() => {
        const r = canvas.getBoundingClientRect(), scale = canvas.width / r.width
        const size = box.width * scale
        ctx.drawImage(canvas, (box.left - r.left) * scale, (box.top - r.top) * scale - 2.65 * size, size * 2, size, 0, 0, 200, 100)
        const pixels = ctx.getImageData(0, 0, 200, 100).data
        let shell = 0, mango = 0
        for (let i = 0; i < pixels.length; i += 4) {
          const red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2]
          if (i / 4 % 200 < 100 && red > 120 && red < 220 && Math.abs(red - blue) < 22 && Math.abs(green - blue) < 22) shell++
          if (red > blue + 65 && green > blue + 30) mango++
        }
        resolve({ shell, mango })
      })
    }))
    ok('a quick departure shows the Nairobi oysters without the Tokyo mangoes',
      (await saved(fast)).released.join() === 'MY350' && cargo.shell > 500 && cargo.mango < 100, JSON.stringify(cargo))
    await end(ok, fast)
    const q = await open({}, '?flat', 0); await q.addInitScript(() => { window.seen = []; const read = WebGL2RenderingContext.prototype.readPixels; WebGL2RenderingContext.prototype.readPixels = function (...a) { read.apply(this, a); const t = performance.now(); while (performance.now() - t < 1200); if (!document.querySelector('.loader:not(.up)')) window.seen.push(getComputedStyle(this.canvas).opacity) } }); await q.goto(base); await q.waitForFunction(() => !document.querySelector('.loader') && getComputedStyle(document.querySelector('canvas.stage')).opacity === '1', null, { timeout: 60000 })
    await q.waitForTimeout(500); const seen = await q.evaluate(() => window.seen); ok('the warm-up is not seen when the 3D is late', seen.length > 0 && seen.every(o => o === '0'), seen.join()); await end(ok, q)
  },
  async navigation(ok) { // the four pages and the ways between them
    const p = await open({}); for (const [i, name, head] of [[1, 'Map', /^\d\d:\d\d$/], [2, 'Shipments', /^Shipments$/], [3, 'Reports', /./], [0, 'Loading', /^Tokyo$/]]) { await p.mouse.click(...await mid(p, 'nav a', i)); await p.waitForTimeout(1200); ok(`${name} opens`, head.test(await h1(p)) && await p.locator('nav a[aria-current]').innerText() === name && await p.locator(`main.${name.toLowerCase()}`).count() === 1, await h1(p)); ok(`${name} names the tab`, (await p.title()).includes(name), await p.title()) }
    await p.locator('nav a').nth(2).click(); await p.waitForTimeout(900); await p.locator('tbody a').first().click(); await p.waitForTimeout(900); const id = (await p.evaluate(() => location.hash)).split('/')[2]; ok('a row opens its load', /^MF-\d+$/.test(id) && await p.locator('.info h2').innerText() === id, id); await p.goBack(); await p.waitForTimeout(900); ok('Back returns to the list', await h1(p) === 'Shipments'); await p.goForward(); await p.waitForTimeout(900); ok('Forward returns to the load', await p.locator('.info h2').innerText() === id); await p.locator('.logo').click(); await p.waitForTimeout(900); ok('the logo goes home', await h1(p) === 'Tokyo', await h1(p))
    const top = () => p.evaluate(() => Math.round(scrollY)), hash = () => p.evaluate(() => location.hash); await p.locator('nav a').nth(2).click(); await p.waitForTimeout(900); await p.evaluate(() => scrollTo(0, 500)); await p.waitForTimeout(100); await p.locator('nav a').nth(1).evaluate(e => e.click()); await p.waitForTimeout(900); await p.goBack(); await p.waitForTimeout(900); const back = await top(); await p.locator('nav a').nth(1).evaluate(e => e.click()); await p.waitForTimeout(900); await p.locator('nav a').nth(2).click(); await p.waitForTimeout(900); ok('Back returns to the same height, a link starts at the top', back === 500 && await top() === 0, `${back} and ${await top()}`)
    await p.evaluate(() => scrollTo(0, 100)); await p.locator('nav a').nth(3).evaluate(e => e.click()); await p.waitForTimeout(900)
    const heights = []
    for (const step of ['goBack', 'goBack', 'goBack', 'goForward', 'goForward']) {
      await p[step](); await p.waitForTimeout(900); heights.push(await top())
    }
    ok('each visit to the same list remembers its own height', heights.join() === '100,0,500,0,100', heights.join())
    // Switching back while the first plane is rolling away must bring its model back too.
    const paint = (selector = '[data-plane]') => p.evaluate(selector => new Promise(resolve => {
      const canvas = document.querySelector('canvas.stage'), plane = document.querySelector(selector).getBoundingClientRect()
      const height = plane.height || plane.width * 0.3
      const c = document.createElement('canvas'); c.width = 80; c.height = 30
      const ctx = c.getContext('2d')
      dispatchEvent(new Event('scroll'))
      requestAnimationFrame(() => {
        const r = canvas.getBoundingClientRect(), scale = canvas.width / r.width
        ctx.drawImage(canvas, (plane.left - r.left) * scale, (plane.bottom - r.top - height) * scale, plane.width * scale, height * scale, 0, 0, 80, 30)
        resolve(ctx.getImageData(0, 0, 80, 30).data.filter((v, i) => i % 4 === 3 && v > 128).length)
      })
    }), selector)
    await p.goto(`${base}#/loading/MY204`); await p.waitForTimeout(2500)
    const initial = await paint()
    await p.evaluate(() => {
      const swap = new MutationObserver(() => { if (document.querySelector('h1').innerText === 'Singapore') { swap.disconnect(); location.hash = '#/loading/MY204' } })
      swap.observe(document.querySelector('h1'), { childList: true, characterData: true, subtree: true })
      location.hash = '#/loading/MY118'
    })
    await p.waitForTimeout(2400)
    const returned = await paint()
    ok('the plane reappears on a quick return', await h1(p) === 'Tokyo' && initial > 100 && returned > initial / 2, `${initial} to ${returned} pixels`)
    // Pick tuna while its model from the list is still animating out.
    await p.locator('nav a').nth(2).click(); await p.waitForTimeout(1500)
    await p.evaluate(() => {
      const choose = new MutationObserver(() => {
        const tuna = document.querySelectorAll('.pick input')[2]
        if (tuna) { choose.disconnect(); tuna.click() }
      })
      choose.observe(document.querySelector('#root'), { childList: true, subtree: true })
    })
    await p.locator('.shelfhead .btn').click(); await p.locator('[data-key=book-tuna]').waitFor()
    await p.waitForTimeout(1300)
    const tunaPixels = await paint('.big3d')
    ok('an early choice keeps its 3D model on the booking form', tunaPixels > 100, String(tunaPixels))
    // while a plane flies off, people go on working
    await p.goto(`${base}#/loading/MY204`); await p.reload(); await p.waitForTimeout(4600); await act(p).click(); await p.waitForTimeout(1200)
    // The map comes after the plane has flown off, which takes more than 2 seconds on any computer. A city seen before that stands where the map is not.
    await p.evaluate(() => { addEventListener('click', () => { const start = performance.now(); window.cities = null; const look = () => { const seen = [...document.querySelectorAll('.pin')].some(e => getComputedStyle(e).visibility === 'visible'); if (seen) window.cities = Math.round(performance.now() - start); else requestAnimationFrame(look) }; look() }, { capture: true, once: true }) })
    await act(p).click(); await p.waitForTimeout(300); ok('a flight counts as released at once', (await saved(p))?.released.join() === 'MY204'); await p.locator('nav a').nth(1).click(); await p.waitForFunction(() => window.cities, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1200); const first = await p.evaluate(() => window.cities), shown = await p.locator('.pin').evaluateAll(l => l.filter(e => getComputedStyle(e).visibility === 'visible').length); ok('no city stands in the wrong place on the map', shown === 7 && first >= 2000, `${shown} cities, the first after ${first} ms`)
    await p.goto(`${base}#/loading/MY027`); await p.waitForTimeout(1500); for (let i = 0; i < 3 && await act(p).innerText() !== 'Release flight'; i++) { await act(p).click(); await p.waitForTimeout(1200) } await act(p).click(); await p.waitForTimeout(300); await p.locator('.flights a').nth(5).click(); await p.waitForTimeout(4500); ok('a flight picked during a take-off stays open', await h1(p) === 'Sydney' && await hash() === '#/loading/MY412' && (await saved(p)).released.length === 2, `${await h1(p)} ${await hash()}`); await end(ok, p)
  },
  async keyboard(ok) {
    const p = await open({}); const names = []
    for (let i = 0; i < 9; i++) { await p.keyboard.press('Tab'); names.push(await p.evaluate(() => (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent).slice(0, 26))) }
    ok('tab order', names[0] === 'Skip to content' && names[2] === 'Loading', names.join(' | '))
    const mute = await p.locator('button[data-load]').evaluateAll(l => l.filter(e => { const flat = s => s.replace(/\s+/g, ' ').trim(); return !flat(e.getAttribute('aria-label')).includes(flat(e.innerText)) }).map(e => `${e.getAttribute('aria-label')} shows ${e.innerText.replace(/\s+/g, ' ')}`)); ok('a load is called what it shows, hours included', !mute.length, mute[0])
    const n = await p.locator('.queue .load').count(); await p.locator('.queue .load').first().focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(1100); ok('Enter loads cargo', await p.locator('.queue .load').count() === n - 1)
    ok('focus is not lost after loading', await p.evaluate(() => document.activeElement !== document.body), await p.evaluate(() => document.activeElement.outerHTML.slice(0, 70)))
    await p.goto(`${base}#/map/MY118`); await p.waitForTimeout(1200); await p.locator('.scrub input').focus(); const a = await p.locator('.time').innerText(); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight'); ok('arrows move the time', a !== await p.locator('.time').innerText())
    if (out) await p.screenshot({ path: `${out}/focus.jpg` })
    await p.goto(`${base}#/shipments/MF-2053`); await p.waitForTimeout(1200); const words = async () => `${await p.locator('.ripen .big').innerText()}, ${await p.locator('.ripen .range span').innerText()}`, read = [await words()]; await p.locator('.ripen input').focus(); await p.keyboard.press('ArrowRight'); read.push(await words()); for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight'); read.push(await words()); ok('arrows count whole hours of freshness', read.join(' | ') === '8 h left, Now | 7 h left, In 1 hour | 1 h left, In 7 hours', read.join(' | '))
    await p.goto(`${base}#/shipments/MF-2041`); await p.waitForTimeout(900); await p.locator('.ripen .btn').focus(); await p.keyboard.press('Enter'); const facts = await p.locator('.facts dd').last().innerText(); ok('landing means the same everywhere on the page', await p.locator('.ripen .big').innerText() === facts, `${await p.locator('.ripen .big').innerText()} and ${facts}`)
    const slider = p.locator('.ripen input'), label = p.locator('.ripen .range span')
    const landing = await label.innerText(), spoken = await slider.getAttribute('aria-valuetext')
    await slider.press('ArrowRight'); await slider.press('ArrowLeft')
    ok('landing and the nearest whole hour have distinct visible and spoken times',
      landing.includes('08:18') && spoken === landing && await label.innerText() === 'In 10 hours' &&
      await slider.getAttribute('aria-valuetext') === 'In 10 hours' && await p.locator('.ripen .big').innerText() === '31 h left', landing)
    const nowX = await p.locator('.chart path[stroke-dasharray]').evaluate(path => path.getPointAtLength(0).x)
    // The chart starts six hours before 22:00 and ends at Tokyo's 08:18 arrival.
    ok('the temperature forecast starts at the current time', Math.abs(nowX - 600 * 360 / (360 + 618)) < 0.3, String(nowX))
    await p.goto(`${base}#/shipments/MF-2042`); await p.locator('.info h2').filter({ hasText: 'MF-2042' }).waitFor()
    const within = await p.locator('.chart svg').evaluate(svg => {
      const band = svg.querySelector('rect').getBBox()
      return [...svg.querySelectorAll('path')].every(path => { const r = path.getBBox(); return r.y >= band.y - 0.001 && r.y + r.height <= band.y + band.height + 0.001 })
    })
    ok('the plotted temperatures stay in the stated range', within)
    await p.locator('.skip').focus(); await p.keyboard.press('Enter'); ok('skip link moves to the content', await p.evaluate(() => document.activeElement.id === 'main')); await p.locator('nav a').nth(0).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(1200); ok('Enter follows a link', await h1(p) === 'Tokyo' && await p.evaluate(() => document.activeElement.id === 'main'), await h1(p))
    for (let i = 0; i < 3 && await act(p).innerText() !== 'Release flight'; i++) { await act(p).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(1500) } await act(p).focus(); await p.keyboard.press('Space'); await p.waitForTimeout(3900); ok('a flight is released from the keyboard', (await saved(p)).released.join() === 'MY204', (await saved(p)).released.join()); await end(ok, p)
  },
  async history(ok) {
    const p = await open({}, '#/shipments/MF-2041'); ok('pasted link opens the load', /MF-2041/.test(await p.locator('.info h2').innerText())); const path = () => p.evaluate(() => location.hash)
    await p.goto(`${base}#/shipments?goods=tuna&q=male`); await p.waitForTimeout(900); const rows = await p.locator('tbody tr').count(); ok('filter from a link', rows > 0 && rows < 5, String(rows)); await p.reload(); await p.waitForTimeout(4300); ok('refresh keeps the filter', await p.locator('tbody tr').count() === rows)
    await p.locator('tbody tr').first().click(); await p.waitForTimeout(900); await p.locator('nav a').nth(3).click(); await p.waitForTimeout(900); await p.goBack(); await p.waitForTimeout(900); await p.goBack(); await p.waitForTimeout(900); ok('Back twice returns to the filter', await path() === '#/shipments?goods=tuna&q=male' && await p.locator('tbody tr').count() === rows, await path())
    // the address follows the search box a moment later, and what happens in that moment must not be undone
    const box = p.locator('.search input'); await p.locator('nav a').nth(2).click(); await p.waitForTimeout(600); ok('the Shipments link clears the search', await box.inputValue() === '' && await p.locator('tbody tr').count() > 20, `${await box.inputValue()} ${await p.locator('tbody tr').count()}`)
    await box.fill('karachi')
    await p.locator('a[href="#/shipments/MF-2041"]').evaluate(a => a.click())
    await p.locator('.info').waitFor(); await p.goBack(); await box.waitFor()
    ok('Back keeps a search when a result opens immediately', await path() === '#/shipments?q=karachi' && await box.inputValue() === 'karachi' && await p.locator('tbody tr').count() === 3, await path())
    await box.fill('a'); await p.locator('.kinds button').first().click(); await p.waitForTimeout(500); ok('a filter chosen while typing stays', await path() === '#/shipments?goods=mango&q=a', await path()); await box.fill('ka'); await p.locator('nav a').nth(1).click(); await p.waitForTimeout(1300); ok('leaving while typing leaves', await path() === '#/map' && await p.locator('main.map').count() === 1, await path())
    for (let i = 0; i < 12; i++) { await p.locator('nav a').nth(i * 3 % 4).click(); await p.waitForTimeout(60) } await p.waitForTimeout(1300); ok('fast clicking settles', await p.evaluate(() => location.hash.slice(2).startsWith(document.querySelector('nav a[aria-current]').textContent.toLowerCase()) && document.querySelector('main').className.includes(location.hash.slice(2).split('/')[0])), await path()); ok('one page shown', await p.locator('main').count() === 1)
    for (const h of ['#/loading/NOPE', '#/shipments/<img src=x onerror=alert(1)>', '#/nothing', '#/shipments?goods=__proto__&sort=constructor']) { await p.evaluate(x => { location.hash = x }, h); await p.waitForTimeout(500); ok(`bad link is safe ${h}`, await p.locator('h1').count() === 1 && await p.locator('main img[src="x"]').count() === 0) }
    // a long page must not leave empty space under the shorter one after it
    for (const [width, height, from, to] of [[1440, 900, 'shipments', 'reports'], [1440, 900, 'shipments', 'shipments/new'], [390, 844, 'loading', 'map']]) { await p.setViewportSize({ width, height }); for (const x of [from, to]) { await p.evaluate(h => { location.hash = `#/${h}` }, x); await p.waitForTimeout(900) } const spare = await p.evaluate(() => { const foot = parseFloat(getComputedStyle(document.querySelector('#root')).paddingBottom), end = Math.max(innerHeight, scrollY + foot + document.querySelector('main').getBoundingClientRect().bottom); return Math.round(document.documentElement.scrollHeight - end) }); ok(`nothing below the end of ${to} at ${width} pixels`, spare <= 1, `${spare} pixels`) }
    // what the page shows can be typed as it is shown, and letters with marks can be typed without them
    await p.goto(`${base}?flat#/shipments/new`); await p.waitForTimeout(700); await p.locator('#f-from').fill('Đà Nẵng'); await p.locator('#f-grower').fill('Farm'); await p.locator('form .btn').click(); await p.waitForTimeout(500); await p.locator('nav a').nth(2).click(); await p.waitForTimeout(700)
    const find = async q => { await p.locator('.search input').fill(q); await p.waitForTimeout(300); return p.locator('tbody tr').count() }, flight = await find('MY 204'); ok('a flight number is found as it is shown', flight > 0 && flight === await find('MY204'), String(flight)); const place = await find('da nang'); ok('a place is found without its marks', place === 1, String(place))
    await p.setViewportSize({ width: 1440, height: 900 })
    await p.goto(base + '?flat#/shipments/new')
    await p.locator('#f-from').fill('New  York'); await p.locator('#f-grower').fill('Test   Farm')
    await p.locator('form .btn').click(); await p.locator('.g-ship .backlink').click()
    await p.locator('.search input').fill('')
    const row = p.locator('tbody tr', { hasText: 'MF-2102' })
    const shown = await row.locator('.c-from').innerText()
    ok('search matches the visible spacing of a booked city', shown === 'New York' && await find(shown) === 1 && await row.isVisible(), shown)
    ok('extra spaces in search and grower names do not hide a load', await find('New   York') === 1 && await find('Test Farm') === 1 && await find('MY  204') > 0)
    ok('the stored booking keeps the original spacing', (await saved(p)).loads.at(-1).from === 'New  York')
    await end(ok, p)
    // The six Tokyo loads fit. A seventh booking has to wait until a bay is freed.
    const full = await open({ viewport: { width: 1280, height: 720 } }, '?flat#/shipments/new', 700)
    await full.locator('#f-from').fill('W'.repeat(40)); await full.locator('#f-grower').fill('W'.repeat(40)); await full.locator('form .btn').click()
    await full.locator('.info').waitFor(); await full.waitForTimeout(500)
    ok('long names leave the load button above the chart and clickable', await full.locator('.info .btn').evaluate(el => {
      const r = el.getBoundingClientRect()
      return r.bottom <= document.querySelector('.temp').getBoundingClientRect().top && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
    }))
    const seventh = (await saved(full)).loads.at(-1).id
    await full.locator('nav a').first().click()
    for (const id of ['MF-2044', 'MF-2045', 'MF-2046']) await full.locator(`.queue [data-load="${id}"]`).click()
    const item = full.locator(`.queue [data-load="${seventh}"]`), notice = full.locator('.wait [role=status]')
    await item.click()
    ok('a seventh click explains why the load is still waiting', await onPlane(full) === 6 && await item.isVisible() && await notice.isVisible() && /full/i.test(await notice.innerText()) && (await notice.innerText()).includes(seventh))
    await full.goto(`${base}?flat#/shipments/${seventh}`)
    const action = full.locator('.info .btn'), wording = await action.innerText()
    await action.click(); await item.waitFor()
    ok('the detail page warns about the full plane and opens its bays', /full/i.test(wording) && await notice.isVisible() && await onPlane(full) === 6, wording)
    await full.locator('.bays button').first().click()
    await full.locator('.bays .none').waitFor()
    ok('freeing a bay clears the warning', !await notice.isVisible())
    await item.press('Enter')
    await full.locator(`.bay[data-load="${seventh}"]`).waitFor()
    ok('the waiting booking can now be loaded', await onPlane(full) === 6 && (await saved(full)).loads.at(-1).bay !== null)
    await end(ok, full)
    const list = await open({ viewport: { width: 390, height: 844 } }, '?flat#/shipments?sort=weight', 900)
    const height = async () => { await list.waitForTimeout(500); return list.evaluate(() => Math.round(scrollY)) }
    const back = async () => { await list.goBack(); return height() }, forward = async () => { await list.goForward(); return height() }
    await list.evaluate(() => scrollTo(0, 500)); await list.locator('nav a').nth(2).click()
    const fresh = await height()
    await list.evaluate(() => scrollTo(0, 100)); await list.locator('nav a').nth(1).click(); await list.locator('main.map').waitFor()
    const visits = [fresh, await back(), await back(), await forward()]
    ok('consecutive shipment lists have separate scroll positions', visits.join() === '0,100,500,100', visits.join())
    // Replacing the sort keeps this visit but makes its URL identical to the previous one.
    await list.locator('.sort select').selectOption('weight')
    const sameAddress = [await height(), await back(), await forward()]
    ok('changing sort preserves the visit even if both URLs now match', sameAddress.join() === '100,500,100', sameAddress.join())
    await list.goto(base + '?flat#/shipments?q=karachi'); await list.waitForTimeout(500)
    await list.locator('nav a').nth(2).click(); await list.waitForTimeout(500)
    await list.evaluate(() => scrollTo(0, 1200))
    const short = [await back(), await forward()]
    ok('returning through a short list keeps the full list position', short.join() === '0,1200', short.join())
    await end(ok, list)

    for (const step of ['goBack', 'goForward']) {
      const typing = await open({}, '?flat#/shipments?sort=weight', 900)
      const field = typing.locator('.search input')
      await typing.locator('nav a').nth(2).click(); await typing.waitForTimeout(400)
      if (step === 'goForward') { await typing.goBack(); await typing.waitForTimeout(400) }
      await field.fill('karachi'); await typing[step](); await typing.waitForTimeout(500)
      const destination = await typing.evaluate(() => location.hash)
      const expected = step === 'goBack' ? '#/shipments?sort=weight' : '#/shipments'
      ok(`${step} while typing leaves the destination filter intact`, destination === expected && await field.inputValue() === '' && await typing.locator('tbody tr').count() === 31, destination)
      await field.fill('karachi'); await field.fill('male'); await typing.waitForTimeout(400)
      ok('only the latest search replaces the current address', await field.inputValue() === 'male' && new URLSearchParams(typing.url().split('#/shipments?')[1]).get('q') === 'male')
      await end(ok, typing)
    }
    // a full queue and the longest names the booking form takes
    const q = await open({ viewport: { width: 1280, height: 720 } }, '?flat', 800); await q.evaluate(() => { const kinds = ['strawberry', 'tuna', 'vaccine'], loads = Array.from({ length: 12 }, (_, i) => ({ id: `MF-${2101 + i}`, kind: kinds[i % 3], tonnes: 10, fresh: 110, from: 'Llanfairpwllgwyngyllgogerychwyrndrobwll', grower: 'W'.repeat(40), flight: 'MY204', bay: null })); localStorage.setItem('mayfly:shift:1', JSON.stringify({ loads, released: [], detour: false })) }); await q.reload(); await q.waitForTimeout(1200)
    const clash = sel => q.locator(sel).evaluateAll(l => { const r = l.map(e => { const g = document.createRange(); g.selectNodeContents(e); return [e.innerText.replace(/\s+/g, ' '), g.getBoundingClientRect()] }); return [...r.filter(([, x]) => x.left < 0 || x.right > innerWidth).map(([a]) => `${a} is off the screen`), ...r.flatMap(([a, x], i) => r.slice(i + 1).filter(([, y]) => x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1).map(([b]) => `${a} covers ${b}`))].slice(0, 2).join(', ') })
    ok('a long queue leaves the bays in view on desktop', await q.locator('.bays').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
    const queue = await clash('.queue .what, .act h2'); ok('twelve waiting loads can all be read', !queue, queue)
    for (const width of [320, 375, 1280]) { await q.setViewportSize({ width, height: 720 }); await q.evaluate(() => { location.hash = '#/shipments/MF-2101' }); await q.waitForTimeout(500); const tight = await clash('.trip b, .trip span, .ripen .big, .ripen .btn, .temphead h2, .temphead p'); ok(`the longest names fit at ${width} pixels`, !tight, tight) } await end(ok, q)
  },
  async storage(ok) { const c = await browser.getStore().newContext({ viewport: { width: 1440, height: 900 } }); for (const v of ['{', '{"loads":[{"id":"<b>"}],"released":[1]}', 'null', '{"loads":[],"released":[],"detour":false}']) { const p = await c.newPage(); let e = ''; p.on('pageerror', x => { e = x.message }); await p.addInitScript(x => localStorage.setItem('mayfly:shift:1', x), v); await p.goto(`${base}?flat`); await p.waitForTimeout(700); ok('damaged saved shift recovers', !e && await p.locator('.queue .load').count() > 0, v.slice(0, 24)); await p.close() } await c.close()
    const p = await open({}, '?flat', 1500); await p.locator('.queue .load').first().click(); await p.waitForTimeout(300); const on = await onPlane(p); await p.reload(); await p.waitForTimeout(1500); ok('cargo stays aboard after a refresh', on === 4 && await onPlane(p) === on, String(await onPlane(p)))
    for (let i = 0; i < 3 && await act(p).innerText() !== 'Release flight'; i++) { await act(p).click(); await p.waitForTimeout(300) } await act(p).click(); await p.waitForTimeout(500); await p.reload(); await p.waitForTimeout(1500); ok('a released flight stays released after a refresh', (await saved(p)).released.join() === 'MY204' && /Released/.test(await p.locator('.flights a').first().innerText()) && await h1(p) === 'Singapore', await h1(p)); await end(ok, p)
    // Restored numbers can span both supported lengths.
    const numbers = await open({}, '?flat#/shipments/new', 800)
    const { startState, landsAt, FLIGHTS, NOW } = await import('../src/domain.ts')
    const seed = startState()
    seed.loads.push({ ...seed.loads[0], id: 'MF-9999', bay: null })
    const restore = async state => {
      await numbers.evaluate(s => localStorage.setItem('mayfly:shift:1', JSON.stringify(s)), state)
      await numbers.reload()
      await numbers.locator('.loader').waitFor({ state: 'detached' })
    }
    await restore(seed)
    await numbers.locator('#f-from').fill('Goa'); await numbers.locator('#f-grower').fill('Farm')
    await numbers.locator('form .btn').click(); await numbers.locator('.g-ship .backlink').click()
    await numbers.locator('.sort select').selectOption('id')
    const ids = await numbers.locator('tbody .c-id').allTextContents()
    ok('Number orders bookings across the fifth digit', ids.slice(-2).join() === 'MF-9999,MF-10000', ids.slice(-2).join())
    await numbers.goto(base + '?flat#/shipments/MF-2041')
    seed.loads[0].fresh = landsAt(FLIGHTS[0], false) - NOW
    await restore(seed)
    await numbers.getByRole('button', { name: 'Show at landing' }).click()
    const fact = await numbers.locator('.info dd').last().innerText()
    ok('expiry at landing agrees with the preview', fact === 'Spoiled' && await numbers.locator('.ripen .big').innerText() === fact, fact)
    for (const fresh of [4, 0, 0.1, 41]) {
      seed.loads[0].fresh = fresh
      await restore(seed)
      await numbers.getByRole('button', { name: 'Show at landing' }).click()
      const slider = numbers.locator('.ripen input'), label = numbers.locator('.ripen .range span')
      const time = await label.innerText(), left = await numbers.locator('.ripen .big').innerText()
      ok(`landing preview with ${fresh} h of freshness shows arrival and remaining life`,
        time === 'At 08:18' && await slider.getAttribute('aria-valuetext') === time &&
        await slider.inputValue() === '10' && left === (fresh > 10 ? '30 h left' : 'Spoiled'), time + ', ' + left)
      await slider.press('ArrowLeft')
      ok(`the slider can leave the landing preview with ${fresh} h of freshness`, await label.innerText() === 'In 9 hours', await label.innerText())
    }
    // Simulate a legacy save being replaced before its storage event arrives.
    await numbers.goto(base + '?flat#/shipments/MF-9999')
    await numbers.locator('.info h2', { hasText: 'MF-9999' }).waitFor()
    seed.loads.at(-1).kind = 'tuna'
    await numbers.evaluate(s => localStorage.setItem('mayfly:shift:1', JSON.stringify(s)), seed)
    await numbers.getByRole('button', { name: 'Put on the plane' }).click()
    await numbers.waitForTimeout(500)
    ok('a reused number on the same flight must still identify the same goods', (await saved(numbers)).loads.at(-1).bay === null && await h1(numbers) === 'Tuna')
    // A partial save can be completed by booking for the remaining flights.
    const single = startState()
    single.loads = [single.loads[0]]
    await numbers.goto(base + '?flat#/loading/MY118')
    await restore(single)
    const auto = numbers.getByRole('button', { name: 'Load it for me' })
    const needsBooking = async () => !await auto.count() && /book/i.test(await numbers.locator('.act p').innerText())
    ok('a flight without bookings asks for freight and never claims all aboard',
      await needsBooking() && await numbers.locator('.wait h2').innerText() !== 'All aboard', await numbers.locator('.wait h2').innerText())
    await restore({ ...single, loads: seed.loads.filter(l => l.id === 'MF-2053') })
    ok('a load that cannot survive the mandatory detour also needs another booking', await needsBooking())
    await numbers.goto(base + '?flat#/loading/MY204')
    single.loads[0].bay = null
    single.loads[0].fresh = 0
    await restore(single)
    ok('a spoiled queue offers no empty plan', await needsBooking() && await numbers.locator('.queue .load').count() === 1)
    single.loads[0].bay = 2
    await restore(single)
    const action = await act(numbers).innerText()
    await act(numbers).click()
    await numbers.locator('.queue [data-load=MF-2041]').waitFor()
    ok('a plan that only unloads spoiled cargo says so', /unload/i.test(action) && await needsBooking(), action)
    single.loads[0].bay = null
    single.loads[0].fresh = 41
    await restore(single)
    await auto.click()
    await numbers.getByRole('button', { name: 'Release flight' }).waitFor()
    ok('one viable load can still be planned and shown as aboard', await numbers.locator('.wait h2').innerText() === 'All aboard' && !await auto.count())
    await numbers.goto(base + '?flat#/map/MY204')
    seed.loads[0].fresh = 0
    await restore(seed)
    const bar = id => numbers.locator(`.decay a[href="#/shipments/${id}"] .bar i`).evaluate(el => el.getBoundingClientRect().width)
    const startWidth = await bar('MF-2041')
    ok('freight spoiled at the start has an empty bar beside a full one', startWidth === 0 && await bar('MF-2042') > 0 &&
      await numbers.locator('.decay .num').first().innerText() === 'Spoiled', String(startWidth))
    await numbers.locator('.scrub input').press('ArrowRight')
    ok('a spoiled bar stays empty after advancing time', await bar('MF-2041') === 0)
    await numbers.locator('.scrub input').press('Home')
    ok('rewinding the map cannot refill a spoiled bar', await bar('MF-2041') === 0)
    await numbers.goto(base + '?flat#/shipments/MF-2041')
    seed.loads[0].fresh = 0.9999999999999999
    await restore(seed)
    ok('a fraction below one hour now still has no whole hours left', await numbers.locator('.ripen .big').innerText() === '0 h left')
    seed.loads[0].fresh = 11.293934734492593
    await restore(seed)
    await numbers.getByRole('button', { name: 'Show at landing' }).click()
    const detail = await numbers.locator('.info dd').last().innerText(), preview = await numbers.locator('.ripen .big').innerText()
    await numbers.locator('.g-ship .backlink').click()
    const listed = await numbers.locator('tbody tr', { hasText: 'MF-2041' }).locator('.left').innerText()
    ok('a fraction below one hour at landing agrees in the list, facts and preview',
      detail === '0 h left' && preview === detail && /Tight, 0\s+h/.test(listed), [listed, detail, preview].join(' / '))
    await end(ok, numbers)
    // A restricted browser may expose the lock API but deny requests and storage.
    const restricted = await open({}, '?flat', 800)
    await restricted.evaluate(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Storage denied', 'SecurityError') } })
      Object.defineProperty(navigator, 'locks', { value: { request: async () => { throw new DOMException('Locks denied', 'SecurityError') } } })
    })
    for (const id of ['MF-2044', 'MF-2045']) await restricted.locator(`.queue [data-load="${id}"]`).click()
    ok('the shift still works in memory when storage and locks are denied', await onPlane(restricted) === 5)
    await end(ok, restricted)
    // Two real clicks in separate tabs can reach the app before either storage event.
    const a = await open({}, '?flat#/shipments/new', 800), b = await a.context().newPage()
    await b.goto(base + '?flat#/loading/MY204'); await b.locator('.loader').waitFor({ state: 'detached' })
    await a.locator('#f-from').fill('Goa'); await a.locator('#f-grower').fill('Farm')
    await a.locator('.pick input').nth(2).check()
    const hold = async (tab, selector) => { await tab.mouse.move(...await mid(tab, selector)); await tab.mouse.down() }
    await Promise.all([hold(a, 'form .btn'), hold(b, '.queue [data-load=MF-2044]')])
    await Promise.all([a.mouse.up(), b.mouse.up()])
    await a.waitForTimeout(800)
    const both = async tab => {
      const loads = (await saved(tab))?.loads ?? []
      return loads.length === 32 && loads.some(l => l.id === 'MF-2101' && l.kind === 'tuna') && loads.some(l => l.id === 'MF-2044' && l.bay !== null)
    }
    const showsBoth = async () => await b.locator('.bay[data-load=MF-2044]').isVisible() && await b.locator('.queue [data-load=MF-2101]').isVisible()
    ok('simultaneous booking and loading both survive in both tabs', await both(a) && await both(b) && await showsBoth() && await a.locator('.info h2').isVisible())
    await b.reload(); await b.locator('.bays').waitFor()
    ok('both changes survive a reload', await both(b) && await showsBoth())
    await a.goto(base + '?flat#/shipments/new'); await a.locator('#f-from').fill('Goa'); await a.locator('#f-grower').fill('Farm')
    const before = (await saved(a)).loads.length
    await a.locator('form .btn').dblclick(); await a.locator('.info h2').waitFor()
    const added = (await saved(a)).loads.slice(before)
    ok('a double click books only one load', added.length === 1 && await a.locator('.info h2').innerText() === added[0].id, String(added.length))
    await end(ok, a)
    // a booking that could not be read back must not be saved, or the whole shift is lost with it
    const q = await open({}, '?flat', 1500), show = async (t, h) => { await t.evaluate(x => { location.hash = x }, h); await t.waitForTimeout(500) }; await show(q, '#/shipments/new'); await q.locator('#f-from').fill('<>'); await q.locator('#f-grower').fill('Farm'); await q.locator('form .btn').click(); await q.waitForTimeout(500); ok('a name with nothing in it is refused', await q.locator('#e-from').count() === 1); if (!await q.locator('#e-from').count()) await show(q, '#/shipments/new')
    await q.locator('#f-from').fill('Goa'); await q.locator('#f-grower').fill('Farm'); await q.locator('form .btn').click(); await q.waitForTimeout(500); const id = (await q.evaluate(() => location.hash)).split('/')[2]; await q.reload(); await q.waitForTimeout(1500); ok('a booked load is still there after a refresh', (await saved(q)).loads.some(l => l.id === id) && await q.locator('.info h2').count() === 1)
    // the same shift open in a second tab
    const r = await q.context().newPage(), aboard = async () => (await saved(q)).loads.filter(l => l.flight === 'MY204' && l.bay !== null).length; await r.goto(`${base}?flat#/loading/MY204`); await r.waitForTimeout(1200); await show(q, '#/loading/MY204'); await q.locator('.queue .load').first().click(); await r.waitForTimeout(300); ok('another tab shows the change', await onPlane(r) === 4, String(await onPlane(r))); await r.locator('.queue .load').first().click(); await q.waitForTimeout(300); ok('and does not undo it', await aboard() === 5 && await onPlane(q) === 5, String(await aboard()))
    await show(r, '#/shipments/new'); await r.locator('#f-from').fill('Goa'); await r.locator('#f-grower').fill('Farm'); for (let i = 0; i < 3 && await act(q).innerText() !== 'Release flight'; i++) { await act(q).click(); await q.waitForTimeout(300) } await act(q).click(); await q.waitForTimeout(500); const n = (await saved(r)).loads.length; await r.locator('form .btn').click(); await r.waitForTimeout(500); ok('a booking moves on when its flight has left', (await saved(r)).loads.length === n + 1 && (await saved(r)).loads.at(-1).flight === 'MY118')
    await q.evaluate(() => { const s = JSON.parse(localStorage.getItem('mayfly:shift:1')); s.loads = s.loads.slice(0, 5); localStorage.setItem('mayfly:shift:1', JSON.stringify(s)) }); await r.waitForTimeout(500); ok('a load that is gone gives way to the list', await h1(r) === 'Shipments', await h1(r)); await end(ok, q)
  },
  async calm(ok) { const p = await open({ reducedMotion: 'reduce' }); const plane = await until(p, '.flights li:nth-child(5) a', 'Nairobi'); if (out) await p.screenshot({ path: `${out}/calm.jpg` }); ok('next plane at once', plane <= 300, `${plane} ms`); await p.locator('.flights a').nth(0).click(); await p.waitForTimeout(300); await p.locator('.act .loud').click(); await p.waitForTimeout(300); if (/Release/.test(await p.locator('.act .loud').innerText())) { await p.locator('.act .loud').click(); await p.waitForTimeout(400) } ok('release works', (await saved(p)).released.length === 1)
    const page = await until(p, 'nav a:nth-child(3)', 'Shipments'); ok('pages change at once', page <= 400, `${page} ms`); const moving = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect.getComputedTiming().endTime > 1).map(a => a.animationName || a.transitionProperty).join()); ok('nothing on the page keeps moving', !moving, moving)
    await p.locator('nav a').first().click(); await p.waitForTimeout(1200)
    // CSS animation lists omit WebGL. Compare the stage as the page opens and after it settles.
    const painted = name => p.evaluate(async name => {
      const flight = name.startsWith('MY')
      const link = flight ? '.flights a[href="#/loading/' + name + '"]' : 'nav a[href="#/' + name + '"]'
      const canvas = document.querySelector('canvas.stage'), small = document.createElement('canvas')
      small.width = 180; small.height = 110
      const ctx = small.getContext('2d', { willReadFrequently: true })
      const pixels = () => {
        ctx.clearRect(0, 0, 180, 110); ctx.drawImage(canvas, 0, 0, 180, 110)
        return ctx.getImageData(0, 0, 180, 110).data.filter((v, i) => i % 4 === 3 && v > 128).length
      }
      const sample = () => new Promise(resolve => {
        dispatchEvent(new Event('scroll'))
        requestAnimationFrame(() => resolve(pixels()))
      })
      const first = await new Promise((resolve, reject) => {
        const observer = new MutationObserver(() => {
          if (!document.querySelector(flight ? link + '[aria-current]' : 'main.' + name)) return
          observer.disconnect(); clearTimeout(timeout); resolve(sample())
        })
        const timeout = setTimeout(() => { observer.disconnect(); reject(new Error('Page did not open: ' + name)) }, 5000)
        observer.observe(document.querySelector('#root'), { childList: true, subtree: true, attributeFilter: ['aria-current'] })
        document.querySelector(link).click()
      })
      await new Promise(resolve => setTimeout(resolve, 100))
      const opening = await sample()
      await new Promise(resolve => setTimeout(resolve, 1100))
      return [first, opening, await sample()]
    }, name)
    await p.goto(base + '#/loading/MY118')
    await p.locator('.flights a[href="#/loading/MY118"][aria-current]').waitFor()
    for (const name of ['MY031', 'MY118', 'reports', 'shipments']) {
      const [first, opening, settled] = await painted(name)
      ok(`the first reduced-motion frame on ${name} is complete`, settled > 0 && Math.abs(first - settled) <= settled * 0.03, `${first} to ${settled} pixels`)
      ok(`reduced motion shows the final 3D scene on ${name} immediately`, settled > 0 && Math.abs(opening - settled) <= settled * 0.03, `${opening} to ${settled} pixels`)
    }
    await p.goto(base + '#/shipments/MF-2041'); await p.locator('.big3d').waitFor(); await p.waitForTimeout(500)
    const [x, y] = await mid(p, '.big3d')
    const model = () => p.evaluate(() => new Promise(resolve => {
      dispatchEvent(new Event('scroll'))
      requestAnimationFrame(() => {
        const image = document.createElement('canvas'), canvas = document.querySelector('canvas.stage')
        image.width = 180; image.height = 110
        image.getContext('2d').drawImage(canvas, 0, 0, 180, 110)
        resolve(image.toDataURL())
      })
    }))
    await p.mouse.move(x, y); await p.mouse.down()
    const initial = await model()
    await p.mouse.move(x + 30, y)
    const held = await model()
    await p.waitForTimeout(180)
    ok('reduced motion turns a load with the pointer and stops while held', initial !== held && held === await model())
    await p.mouse.move(x, y); await p.mouse.up()
    const released = await model()
    await p.waitForTimeout(180)
    ok('reduced motion leaves the load still after release', released === initial && released === await model())
    await end(ok, p)
    // The same gesture over 100 ms in either direction should cancel at different frame rates.
    const normal = await open({}, '#/shipments/MF-2041')
    await normal.locator('.loader').waitFor({ state: 'detached' })
    const [cx, cy] = (await mid(normal, '.big3d')).map(Math.round)
    await normal.mouse.move(cx, cy); await normal.mouse.down(); await normal.waitForTimeout(200)
    const spin = await normal.evaluate(x => {
      const el = document.querySelector('.big3d'), canvas = document.querySelector('canvas.stage')
      const image = document.createElement('canvas'), ctx = image.getContext('2d')
      image.width = 180; image.height = 110
      const raf = window.requestAnimationFrame
      let pending = [], now = performance.now()
      window.requestAnimationFrame = cb => pending.push(cb)
      const paint = ms => {
        now += ms
        for (const draw of pending.splice(0)) draw(now)
        ctx.clearRect(0, 0, 180, 110); ctx.drawImage(canvas, 0, 0, 180, 110)
        return image.toDataURL()
      }
      const move = clientX => el.dispatchEvent(new PointerEvent('pointermove', { clientX, bubbles: true }))
      try {
        dispatchEvent(new Event('scroll'))
        const start = paint(0)
        move(x + 30)
        const first = paint(100 / 3)
        paint(100 / 3)
        const turned = paint(100 / 3)
        move(x)
        for (let i = 0; i < 11; i++) paint(100 / 12)
        return { moving: start !== first && first !== turned, returned: start === paint(100 / 12) }
      } finally { window.requestAnimationFrame = raf; pending.forEach(cb => raf(cb)) }
    }, cx)
    await normal.mouse.up()
    ok('normal spin has inertia and turns equally over 100 ms at 30 and 120 fps', spin.moving && spin.returned, JSON.stringify(spin))
    await end(ok, normal)
  },
  async flat(ok) { const c = await browser.getStore().newContext(), n = await c.newPage(), code = []; n.on('response', r => { if (r.request().resourceType() === 'script') code.push(r.text().then(t => /\bWebGLRenderer\b/.test(t) && r.url().split('/').pop(), () => false)) }); await n.goto(`${base}?flat`); await n.waitForTimeout(1500); const heavy = (await Promise.all(code)).filter(Boolean); ok('no 3D code is downloaded to show pictures', code.length > 0 && !heavy.length, heavy.join()); await c.close()
    const drags = await open({}, '?flat#/loading/MY204', 1200)
    for (const id of ['MF-2041', 'MF-2044']) {
      await drags.mouse.move(...await mid(drags, `[data-load="${id}"]`)); await drags.mouse.down()
      await drags.mouse.move(...await mid(drags, '.bays li:nth-child(4)'), { steps: 10 }); await drags.mouse.up()
      await drags.waitForTimeout(400)
      const source = id === 'MF-2041' ? '.bays li:nth-child(2)' : '.queue'
      ok(`a drag on still pictures does not click ${id}`, await drags.locator(`${source} [data-load="${id}"]`).isVisible() && !await saved(drags))
    }
    await drags.locator('[data-load=MF-2044]').click(); await drags.waitForTimeout(400)
    ok('a plain click after dragging still loads cargo', await drags.locator('.bay[data-load=MF-2044]').isVisible())
    await drags.goto(base + '?flat#/map/MY118')
    const scrub = drags.locator('.scrub input')
    await scrub.waitFor()
    for (const key of ['Home', 'ArrowRight']) {
      await scrub.press(key)
      const times = await drags.evaluate(async () => {
        // On a busy frame its timestamp can predate the Play click.
        const raf = window.requestAnimationFrame, button = document.querySelector('.scrub button')
        const read = () => document.querySelector('.time').textContent
        const start = read(), stamp = performance.now() - 15
        window.requestAnimationFrame = cb => raf(() => cb(stamp))
        button.click()
        await new Promise(resolve => raf(() => raf(resolve)))
        window.requestAnimationFrame = raf
        const first = read()
        await new Promise(resolve => raf(() => raf(() => raf(resolve))))
        button.click()
        return [start, first, read()]
      })
      ok(`map playback never rewinds after ${key}`, times[1] === times[0] && times[2] > times[0], times.join(' → '))
    }
    await end(ok, drags)
    const p = await open({}, '?flat', 1500); ok('pictures shown', await p.locator('.spot > .thumb').first().isVisible() && await p.locator('.still').isVisible()); if (out) await p.screenshot({ path: `${out}/flat0.jpg` }); await p.locator('.queue .load').first().click(); for (const [i, h] of ['map', 'shipments', 'shipments/MF-2051', 'shipments/new', 'reports'].entries()) { await p.evaluate(x => { location.hash = `#/${x}` }, h); await p.waitForTimeout(800); ok(`${h} opens`, await p.locator('main.flat h1').count() === 1 && (await h1(p)).length > 0, await h1(p)); if (out) await p.screenshot({ path: `${out}/flat${i + 1}.jpg` }) } ok('load saved', (await saved(p)).loads.some(l => l.bay !== null)); ok('no 3D is drawn', await p.evaluate(() => [...document.querySelectorAll('canvas')].every(c => c.hidden)))
    await p.locator('nav a').nth(0).click(); await p.waitForTimeout(500); for (let i = 0; i < 3 && await act(p).innerText() !== 'Release flight'; i++) { await act(p).click(); await p.waitForTimeout(300) } await act(p).click(); await p.waitForTimeout(500); ok('release works', (await saved(p)).released.join() === 'MY204')
    await p.setViewportSize({ width: 390, height: 844 })
    const visibleGoods = await p.locator('button.bay').evaluateAll(bays => bays.length > 0 && bays.every(bay =>
      [...bay.querySelectorAll('b, .thumb')].some(el => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0)))
    ok('each occupied bay identifies its goods on a phone without 3D', visibleGoods)
    await p.locator('nav a').nth(1).click(); await p.waitForTimeout(800); const hidden = await p.locator('.pin:not(.hub)').evaluateAll(l => { const r = l.map(e => [e.innerText, e.getBoundingClientRect()]); return r.flatMap(([a, x], i) => r.slice(i + 1).filter(([, y]) => x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom).map(([b]) => `${a} and ${b}`)) }); ok('no city covers another on a phone', !hidden.length, hidden.join(', ')); if (out) await p.screenshot({ path: `${out}/flatphone.jpg` }); await end(ok, p)
  },
  async slow(ok) { // a computer that needs 300 ms for every frame gets a lighter drawing, and then still pictures
    const p = await open({ deviceScaleFactor: 2 }, '', 0); await p.addInitScript(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 300); window.cancelAnimationFrame = clearTimeout }); await p.reload(); await p.waitForFunction(() => !document.querySelector('.loader'), null, { timeout: 30000 })
    const ratio = () => p.evaluate(() => { const c = document.querySelector('canvas.stage'); return c.hidden ? 0 : Math.round(c.width / parseFloat(c.style.width) * 10) / 10 }), seen = [await ratio()]
    for (let i = 1; i <= 10 && seen.at(-1); i++) { await p.locator('.flights a').nth(i % 2).click(); for (let j = 0; j < 8; j++) { await p.waitForTimeout(300); const r = await ratio(); if (r !== seen.at(-1)) seen.push(r) } }
    ok('fewer pixels first, then still pictures', seen.join() === '2,1,0', seen.join()); ok('pictures shown', await p.locator('main.flat .still').isVisible() && await p.locator('.spot > .thumb').first().isVisible())
    await p.locator('.flights a').nth(0).click(); await p.waitForTimeout(500); const n = await onPlane(p); await p.locator('.queue .load').first().click(); await p.waitForTimeout(300); ok('cargo can still be loaded', await onPlane(p) === n + 1); await p.locator('nav a').nth(1).click(); await p.waitForTimeout(800); ok('the map shows its cities', await p.locator('.pin:not(.hub)').evaluateAll(l => l.length > 0 && l.every(e => !e.style.transform && getComputedStyle(e).visibility === 'visible'))); await end(ok, p)
  },
  async touch(ok) { // hold with a finger, then drag
    const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await p.evaluate(() => document.querySelector('.queue').scrollIntoView({ block: 'end' })); await p.waitForTimeout(400)
    const cdp = await p.context().newCDPSession(p), t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), before = await p.locator('.queue .load').count(), [x, y] = await mid(p, '.queue .load'), [bx, by] = await mid(p, '.bays .none')
    await t('touchStart', x, y); await p.waitForTimeout(350); for (let i = 1; i <= 8; i++) { await t('touchMove', x + (bx - x) * i / 8, y + (by - 60 - y) * i / 8); await p.waitForTimeout(25) } if (out) await p.screenshot({ path: `${out}/touch.jpg` }); await t('touchEnd'); await p.waitForTimeout(900); ok('hold and drag loads cargo', await p.locator('.queue .load').count() === before - 1)
    const y0 = await p.evaluate(() => scrollY), [qx, qy] = await mid(p, '.queue .load'); await t('touchStart', qx, qy); for (let i = 1; i <= 8; i++) { await t('touchMove', qx, qy - 20 * i); await p.waitForTimeout(16) } await t('touchEnd'); await p.waitForTimeout(500); ok('a swipe still scrolls', await p.evaluate(() => scrollY) !== y0, `${y0} ${await p.evaluate(() => scrollY)}`)
    // a drag that ends in an unusual way must not leave the page in the middle of it, or the 3D drawing without a rest
    const fingers = (type, ...at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) }), left = async () => { await p.waitForTimeout(1500); return p.evaluate(() => new Promise(done => { let n = 0; const real = requestAnimationFrame; window.requestAnimationFrame = f => { n++; return real(f) }; setTimeout(() => { window.requestAnimationFrame = real; done(`${n} frames${document.documentElement.classList.contains('carrying') ? ', still carrying' : ''}`) }, 1000) })) }
    await p.evaluate(() => { location.hash = '#/loading/MY031' }); await p.waitForTimeout(2500); await p.evaluate(() => document.querySelector('.queue').scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); const a = await mid(p, '.queue .load', 0), b = await mid(p, '.queue .load', 1), moved = [a[0] + 30, a[1] - 40]
    await fingers('touchStart', a); await p.waitForTimeout(350); await fingers('touchMove', moved); await fingers('touchStart', moved, b); await p.waitForTimeout(350); await fingers('touchEnd'); const two = await left(); ok('a second finger does not leave a load hanging', two === '0 frames', two)
    await fingers('touchStart', a); await p.waitForTimeout(350); await fingers('touchMove', moved); await p.evaluate(() => { location.hash = '#/shipments' }); await p.waitForTimeout(600); await fingers('touchEnd'); const gone = await left(); ok('leaving the page ends the drag', gone === '0 frames', gone); await end(ok, p)

    const resized = await open({}, '#/loading/MY204')
    await resized.setViewportSize({ width: 390, height: 844 }); await resized.waitForTimeout(800)
    await resized.evaluate(() => scrollTo(0, 210))
    const [sx, sy] = await mid(resized, '.queue [data-load=MF-2044]')
    const bay = await resized.getByText('Bay 4', { exact: true }).boundingBox(), plane = await resized.locator('[data-plane]').boundingBox()
    await resized.mouse.move(sx, sy); await resized.mouse.down()
    await resized.mouse.move(bay.x + bay.width / 2, plane.y - 60, { steps: 15 }); await resized.mouse.up()
    await resized.locator('.bay[data-load=MF-2044]').waitFor()
    const loads = (await saved(resized)).loads
    ok('after resizing, a drop on bay 4 leaves bay 2 alone', loads.find(l => l.id === 'MF-2044').bay === 3 && loads.find(l => l.id === 'MF-2041').bay === 1)
    await resized.locator('.bay[data-load=MF-2044]').click()
    await resized.locator('.queue [data-load=MF-2044]').waitFor()
    await resized.evaluate(() => scrollTo(0, 0)); await resized.waitForTimeout(600)
    const target = await resized.getByText('Bay 4', { exact: true }).boundingBox()
    await resized.mouse.move(...await mid(resized, '.bay[data-load=MF-2041]')); await resized.mouse.down()
    await resized.mouse.move(target.x + target.width / 2, target.y + target.height - 11, { steps: 15 }); await resized.mouse.up()
    await resized.waitForTimeout(600)
    ok('the bottom of bay 4 accepts a load from bay 2', (await saved(resized)).loads.find(l => l.id === 'MF-2041').bay === 3)

    await resized.mouse.wheel(0, 210); await resized.waitForTimeout(600)
    await resized.mouse.move(...await mid(resized, '.queue [data-load=MF-2044]')); await resized.mouse.down()
    await resized.mouse.move(bay.x + bay.width / 2, plane.y - 60, { steps: 15 })
    await resized.mouse.wheel(0, 325); await resized.waitForTimeout(600)
    const outside = await resized.locator('.bays').evaluate(el => el.getBoundingClientRect().bottom) < plane.y - 60
    await resized.mouse.up(); await resized.waitForTimeout(600)
    ok('scrolling away while dragging clears the previous target', outside && (await saved(resized)).loads.find(l => l.id === 'MF-2044').bay === null)
    await end(ok, resized)

    const changing = await open({}, '#/loading/MY031')
    await changing.locator('.flights a').first().click(); await changing.waitForTimeout(1800)
    const [cx, cy] = await mid(changing, '.bay[data-load=MF-2042]')
    await changing.mouse.move(cx, cy); await changing.mouse.down(); await changing.mouse.move(cx, cy - 65, { steps: 8 })
    await changing.locator('html.carrying').waitFor()
    await changing.goBack(); await changing.locator('.bay[data-load=MF-2062]').waitFor(); await changing.waitForTimeout(1800)
    const canceled = await changing.locator('html.carrying').count() === 0
    await changing.mouse.move(...await mid(changing, '.bays li:first-child .none'), { steps: 12 }); await changing.mouse.up()
    await changing.waitForTimeout(500)
    const inThird = id => changing.locator(`.bays li:nth-child(3) [data-load="${id}"]`).isVisible()
    const london = await inThird('MF-2062')
    await changing.locator('.flights a').first().click(); await changing.waitForTimeout(1800)
    ok('Back while dragging leaves both flights untouched', canceled && london && await inThird('MF-2042'))
    await end(ok, changing)

    const first = await open({}, '#/loading/MY204'), second = await first.context().newPage()
    second.on('pageerror', e => first.bad.push(e.message))
    second.on('console', m => m.type() === 'error' && first.bad.push(m.text().slice(0, 200)))
    await second.goto(base + '#/loading/MY204'); await second.waitForTimeout(4600)
    for (const tab of [first, second]) {
      const [x, y] = await mid(tab, '.bay[data-load=MF-2042]')
      await tab.mouse.move(x, y); await tab.mouse.down(); await tab.mouse.move(x, y - 70, { steps: 9 })
      await tab.locator('html.carrying').waitFor()
    }
    await second.mouse.move(...await mid(second, '.bay[data-load=MF-2041]'), { steps: 12 }); await second.mouse.up()
    await first.locator('.bays li:nth-child(3) [data-load=MF-2041]').waitFor()
    const stopped = await first.locator('html.carrying').count() === 0
    await first.mouse.move(...await mid(first, '.bays li:first-child .none'), { steps: 12 }); await first.mouse.up()
    await first.waitForTimeout(500)
    const swapped = (await saved(first)).loads
    ok('a drag cannot undo a swap made in another tab', stopped && swapped.find(l => l.id === 'MF-2042').bay === 1 && swapped.find(l => l.id === 'MF-2041').bay === 2)
    await end(ok, first)
  },
  async speed(measure) {
    const p = await open({})
    const fps = async (act, ms = 1500) => {
      const r = p.evaluate(ms => new Promise(d => { const t = []; const s = performance.now(); const f = n => { t.push(n); n - s < ms ? requestAnimationFrame(f) : d(t.slice(1).map((x, i) => x - t[i])) }; requestAnimationFrame(f) }), ms)
      r.catch(() => {}); await act()
      const g = (await r).sort((a, b) => a - b)
      if (!g.length || g.some(t => !Number.isFinite(t) || t <= 0)) throw new Error('Missing or invalid frame interval')
      return `${Math.round(1000 / g[g.length >> 1])} fps, slowest ${Math.round(g.at(-1))} ms`
    }
    measure('switch flight', await fps(() => p.locator('.flights a').nth(3).click())); measure('to map', await fps(() => p.locator('nav a').nth(1).click())); measure('to shipments', await fps(() => p.locator('nav a').nth(2).click())); measure('to reports', await fps(() => p.locator('nav a').nth(3).click())); if (p.bad.length) throw new Error(p.bad.join(' | ')); await p.context().close() },
}
const benchmarks = ['speed'], names = Object.keys(flows), { chosen, error } = choose(names, process.argv.slice(2))
if (error) { console.error(error); process.exit(EXIT.selection) }
// Each flow has a browser of its own, so a flow that gets stuck, and drawing still queued on a slow computer, cannot hold up the next one.
const within = async go => { const b = await launch(); try { return await browser.run(b, go) } finally { await b.close() } }
const result = summarise(await run(flows, chosen, { benchmarks, within, lanes: Number(process.env.LANES) || 7 }), names.length - benchmarks.length)
console.log(result.text); process.exit(result.code)
