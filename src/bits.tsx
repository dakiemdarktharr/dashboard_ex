import type { ReactNode } from 'react'
import sprite from './assets/goods.webp'
import { GOODS, KINDS, verdict, type Kind } from './domain.ts'
import { MARK } from './three/plane.ts'

export const Mark = () => <svg viewBox="0 0 100 100" aria-hidden="true">{MARK.map(d => <path key={d} d={d} fill="currentColor" />)}</svg>
export const Thumb = ({ kind }: { kind: Kind }) => <span className="thumb" aria-hidden="true" style={{ backgroundImage: `url(${sprite})`, backgroundPositionX: `${(KINDS.indexOf(kind) / (KINDS.length - 1)) * 100}%` }} />
/** A block of the page. Its colour is painted by <Tiles>, underneath the 3D canvas. */
export const Tile = ({ tone, area, children, under, label }: { tone: string; area: string; children: ReactNode; under?: ReactNode; label?: string }) =>
  <section className={`tile ${area}`} data-tile={area} data-tone={tone} aria-label={label}>{under && <div className="under">{under}</div>}<div className="body">{children}</div></section>
export const leftText = (hours: number) => { const v = verdict(hours); return v === 'Spoils' ? 'Spoils' : `${v}, ${Math.floor(hours)}\u00a0h` }
export const Left = ({ hours }: { hours: number }) => <span className={`left ${verdict(hours)}`}>{leftText(hours)}</span>
export const nameOf = (k: Kind) => GOODS[k].name
