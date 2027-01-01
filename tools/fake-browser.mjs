// Loaded with --import by the tests: the real command runs, but its browser is a stand-in that says when it was asked for.
// It opens no pages, unless FAKE_PAGES is set. Then its pages accept everything and answer every question with frame times, which is all the speed benchmark needs.
import { chromium } from 'playwright-core'
// With FAKE_PAGES=stuck a click fails at once, and what was being measured fails a little later, while the browser is closing.
const later = ms => new Promise(r => setTimeout(r, ms))
const spot = { nth: () => spot, first: () => spot, click: async () => { if (process.env.FAKE_PAGES === 'stuck') throw new Error('the click never happened') }, count: async () => 0 }
const page = { on: () => {}, goto: async () => {}, waitForTimeout: async () => {}, evaluate: async () => { if (process.env.FAKE_PAGES === 'stuck') { await later(5); throw new Error('the page was closed') } return process.env.FAKE_PAGES === 'no-interval' ? [] : [16, 17, 16] }, locator: () => spot, context: () => context, close: async () => {} }
const context = { newPage: async () => page, close: async () => {} }
chromium.launch = async () => { console.log('BROWSER LAUNCHED'); return { newContext: async () => { if (!process.env.FAKE_PAGES) throw new Error('the fake browser opens no pages'); return context }, close: async () => { await later(process.env.FAKE_PAGES === 'stuck' ? 60 : 0); console.log('BROWSER CLOSED') } } }
