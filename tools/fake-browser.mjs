// Loaded with --import by the tests: the real command runs, but its browser is a stand-in that says when it was asked for.
// It opens no pages, unless FAKE_PAGES is set. Then its pages accept everything and answer every question with frame times, which is all the speed benchmark needs.
import { chromium } from 'playwright-core'
const spot = { nth: () => spot, first: () => spot, click: async () => {}, count: async () => 0 }
const page = { on: () => {}, goto: async () => {}, waitForTimeout: async () => {}, evaluate: async () => [16, 17, 16], locator: () => spot, context: () => context, close: async () => {} }
const context = { newPage: async () => page, close: async () => {} }
chromium.launch = async () => { console.log('BROWSER LAUNCHED'); return { newContext: async () => { if (!process.env.FAKE_PAGES) throw new Error('the fake browser opens no pages'); return context }, close: async () => {} } }
