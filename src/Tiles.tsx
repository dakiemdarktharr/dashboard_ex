import { useEffect, useLayoutEffect, useRef } from 'react'
import { startStage, stageRef, useStageReady } from './stage-ref.ts'

const COUNT = 7
/** The coloured tiles are the same elements on every page. They slide and recolour, so a page change reads as one move. */
export function Tiles({ view }: { view: string }) {
  const refs = useRef<(HTMLDivElement | null)[]>([]), canvas = useRef<HTMLCanvasElement>(null), last = useRef(''), until = useRef(0), ready = useStageReady()
  const place = (glide: boolean) => {
    const found = [...document.querySelectorAll<HTMLElement>('[data-tile]')]
    refs.current.forEach((el, i) => {
      if (!el) return
      const t = found[i]; el.style.transitionDuration = glide ? '' : '0s'
      if (!t) { el.style.opacity = '0'; return }
      const r = t.getBoundingClientRect()
      Object.assign(el.style, { opacity: '1', left: `${r.left + scrollX}px`, top: `${r.top + scrollY}px`, width: `${r.width}px`, height: `${r.height}px` }); el.dataset.tone = t.dataset.tone
    })
  }
  useLayoutEffect(() => { const changed = last.current !== view; if (changed && last.current) until.current = performance.now() + 600; place(performance.now() < until.current); last.current = view })
  useEffect(() => {
    void startStage(canvas.current!)
    const ro = new ResizeObserver(() => { place(performance.now() < until.current); stageRef.current?.wake() }), seen = new Set<Element>()
    const watch = () => { for (const t of document.querySelectorAll('[data-tile]')) if (!seen.has(t)) { seen.add(t); ro.observe(t) } for (const t of seen) if (!t.isConnected) { ro.unobserve(t); seen.delete(t) } }
    watch(); const mo = new MutationObserver(watch); mo.observe(document.getElementById('root')!, { childList: true, subtree: true })
    const f = () => place(false); addEventListener('resize', f); void document.fonts.ready.then(f)
    return () => { ro.disconnect(); mo.disconnect(); removeEventListener('resize', f) }
  }, [])
  return <><div className="tiles" aria-hidden="true">{Array.from({ length: COUNT }, (_, i) => <div key={i} ref={el => { refs.current[i] = el }} />)}</div>{/* unseen until its rehearsal is over, also when the loading screen could not wait for that */}<canvas ref={canvas} className="stage" aria-hidden="true" style={ready === 'on' ? undefined : { opacity: 0 }} /></>
}
