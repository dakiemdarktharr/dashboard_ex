// node tools/pages.mjs <out prefix or -> <WxH>...  walks every page at each size, scrolls through it, and reports sideways overflow and cut words
import { launch } from './shot.mjs'
const [out, ...sizes] = process.argv.slice(2), base = process.env.URL_BASE || 'http://localhost:5190/', q = process.env.QUERY || ''
const pages = ['loading/MY027', 'map/MY118', 'shipments', 'shipments/MF-2051', 'shipments/new', 'reports'], b = await launch()
await Promise.all(sizes.map(async z => {
  const [width, height] = z.split('x').map(Number), phone = Math.min(width, height) < 500, p = await (await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, reducedMotion: process.env.CALM ? 'reduce' : 'no-preference' })).newPage()
  p.on('console', m => /error|warning/.test(m.type()) && console.log(z, m.text().slice(0, 300))); p.on('pageerror', e => console.log(z, 'ERR', e.stack.slice(0, 300)))
  await p.goto(`${base}${q}#/${pages[0]}`); await p.waitForTimeout(5000)
  for (const r of pages) {
    await p.evaluate(h => { location.hash = h }, `#/${r}`); await p.waitForTimeout(1900)
    const bad = await p.evaluate(() => {
      const w = document.documentElement.clientWidth, o = []; if (document.scrollingElement.scrollWidth > w) o.push(`page is ${document.scrollingElement.scrollWidth} wide`)
      for (const e of document.querySelectorAll('header *, main *')) { if (!e.childNodes.length || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue; const c = getComputedStyle(e); if (c.visibility === 'hidden' || !e.getClientRects().length || e.closest('.sr')) continue; const a = document.createRange(); a.selectNodeContents(e); const x = a.getBoundingClientRect(), t = e.closest('.tile')?.getBoundingClientRect(); if (x.width && (x.right > w + 1 || x.left < -1 || (t && (x.right > t.right + 1 || x.left < t.left - 1 || x.bottom > t.bottom + 1)))) o.push(`"${e.textContent.slice(0, 24)}" leaves its tile`); if (parseFloat(c.fontSize) < 12) o.push(`"${e.textContent.slice(0, 24)}" ${c.fontSize}`) }
      return o
    }); if (bad.length) console.log(z, r, [...new Set(bad)].slice(0, 8).join(' | '))
    if (out !== '-') { const tall = await p.evaluate(() => document.documentElement.scrollHeight), n = Math.min(4, Math.ceil(tall / height - 0.05)); for (let i = 0; i < n; i++) { await p.evaluate(y => scrollTo(0, y), i * (height - 80)); await p.waitForTimeout(350); await p.screenshot({ path: `${out}${z}_${pages.indexOf(r)}_${i}.jpg`, type: 'jpeg', quality: 75 }) } }
  }
}))
await b.close()
