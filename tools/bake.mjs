// node tools/bake.mjs  redraws the small still pictures from the 3D models. Needs `npm run dev` running.
import { launch } from './shot.mjs'
import { writeFileSync } from 'node:fs'
const b = await launch(), p = await (await b.newContext({ viewport: { width: 1200, height: 700 } })).newPage(), L = 'http://localhost:5190/tools/lab.html'
for (const [name, q] of [['goods', 'v=sprite'], ['plane', 'v=plane&bare'], ['map', 'v=world&bare']]) {
  await p.goto(`${L}?${q}`); await p.waitForFunction(() => document.title === 'ready')
  const url = await p.evaluate(() => document.querySelector('canvas').toDataURL('image/webp', 0.86)), buf = Buffer.from(url.split(',')[1], 'base64')
  writeFileSync(`src/assets/${name}.webp`, buf); console.log(name, buf.length)
}
await b.close()
