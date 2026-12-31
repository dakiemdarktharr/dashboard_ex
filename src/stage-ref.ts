import { useSyncExternalStore } from 'react'
import { KINDS } from './domain.ts'
import type { Stage } from './three/stage.ts'

export const stageRef: { current: Stage | null } = { current: null }
type Ready = 'wait' | 'on' | 'off'
let ready: Ready = 'wait'
const ls = new Set<() => void>()
const set = (r: Ready) => { ready = r; ls.forEach(l => l()) }
export const useStageReady = () => useSyncExternalStore(l => { ls.add(l); return () => { ls.delete(l) } }, () => ready)

let started = false
export async function startStage(canvas: HTMLCanvasElement) {
  if (started) return
  started = true
  const still = (why: string) => { console.info('Showing still pictures instead of 3D:', why); stageRef.current = null; canvas.hidden = true; set('off') }
  try {
    await new Promise(r => setTimeout(r, 60)) // let the page and the loading screen appear first
    if (new URLSearchParams(location.search).has('flat')) throw new Error('3D turned off')
    const { Stage } = await import('./three/stage.ts'), st = new Stage(canvas)
    stageRef.current = st; await st.warm(KINDS); st.onTooSlow = () => still('this computer draws it too slowly'); set('on')
  } catch (e) { still((e as Error).message) }
}
