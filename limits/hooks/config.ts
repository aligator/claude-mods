/** How the windows are named in the status line, in the order they are shown. */
export const LABELS: Record<string, string> = {
  five_hour: '5h',
  seven_day: '7d',
  spend_limit: '$',
}

/** How often the countdowns to each reset move on. */
export const TICK_MS = 30_000

/** A bar's length in segments, at most and at least. */
export const BAR = { max: 20, min: 8 }

/** A used segment and a free one: slanted parallelograms. */
export const GLYPHS = { used: '▰', free: '▱' }

/** Where a bar's gradient runs, from empty to full: green, then amber, then red. */
export const GRADIENT: ReadonlyArray<{ at: number; color: [number, number, number] }> = [
  { at: 0, color: [0x3f, 0xb9, 0x50] },
  { at: 0.55, color: [0xd2, 0x99, 0x22] },
  { at: 0.8, color: [0xf0, 0x88, 0x3e] },
  { at: 1, color: [0xf8, 0x51, 0x49] },
]

/** The free segments, the window's label, and the countdown. */
export const FREE_COLOR = '#4a505a'
export const LABEL_COLOR = '#c9d1d9'
export const MUTED_COLOR = '#5c6370'

export const STORE_KEY = 'isHidden'
