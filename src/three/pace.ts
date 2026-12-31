// How light the drawing must be on this computer, judged by how long its frames take. No three.js in here, so the tests can run it.

export const FULL = 0, FEWER_PIXELS = 1, NO_SHADOWS = 2, TOO_SLOW = 3
const LATE = 34, HOPELESS = 200, PATIENCE = 3000 // ms: under 30 frames a second, under 5, and how much of that the lightest drawing may show

export class Pace {
  level = FULL
  private running = false; private seen = 0; private slow = 0; private poor = 0

  /** The time before the next frame was a pause or other work, so it says nothing about drawing. */
  rest() { this.running = false }
  /** Judge afresh, but keep what was already found out. */
  restart() { this.rest(); this.seen = this.poor = 0; this.slow = this.level ? 1.01 : 0 }

  /** Call after each frame with the time since the last one, and whether another frame follows at once. */
  frame(gap: number, more: boolean) {
    const counts = this.running; this.running = more
    if (!counts) return
    // a long frame weighs as much as the frames it took the place of, up to six, so one hiccup alone changes nothing
    const weight = Math.min(6, Math.max(1, gap / LATE))
    this.seen += weight; if (this.seen <= 20) return
    if (this.level < NO_SHADOWS) {
      this.slow = gap > LATE ? this.slow + 0.08 * weight : Math.max(this.level ? 1.01 : 0, this.slow - 0.02)
      if (this.slow > 2.4) this.level = NO_SHADOWS; else if (this.slow > 1) this.level = FEWER_PIXELS
    } else if (this.level === NO_SHADOWS) {
      this.poor = Math.max(0, this.poor + (gap > HOPELESS ? Math.min(gap, 500) : -gap))
      if (this.poor > PATIENCE) this.level = TOO_SLOW
    }
  }
}
