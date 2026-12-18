/** How often the rain moves on: ten frames a second is calm enough for a background. */
export const FRAME_MS = 100

/** Rows a drop falls per frame at full pace, at least and at most. */
export const SPEED = { min: 0.35, max: 1 }

/** The rain's pace while the model works, and while it waits for you. */
export const PACE = { working: 1, idle: 0.35 }

/** A trail's length in rows, at least, and at most as a share of the window. */
export const TRAIL = { min: 5, maxShare: 0.6 }

/** The share of a trail's glyphs that change each frame. */
export const FLICKER = 0.04

/**
 * How bright the rain is, 0 to 1: well below full, so the chat in front stays
 * the thing to read. Lower is paler.
 */
export const BRIGHTNESS = 0.6

/** Head to tail, a trail's greens at full brightness, each a `0x00RRGGBB`. */
const FULL_GREENS = [0x8fc49c, 0x4e9a5f, 0x3a7c48, 0x2c6038, 0x22492b, 0x1a3821, 0x132a19]

function dimmed(color: number, factor: number): number {
  const channel = (shift: number) => Math.round(((color >> shift) & 0xff) * factor) << shift

  return channel(16) | channel(8) | channel(0)
}

/** The greens as drawn: dimmed by BRIGHTNESS. */
export const GREENS = FULL_GREENS.map(color => dimmed(color, BRIGHTNESS))

/** Half-width katakana, digits and a few signs: each one cell wide. */
export const GLYPHS = [
  ...Array.from({ length: 0xff9d - 0xff66 + 1 }, (_, index) => 0xff66 + index),
  ...'0123456789Z:.=*+-<>¦'.split('').map(glyph => glyph.codePointAt(0) ?? 0x30),
]

/** The largest Raster a site takes. */
export const MAX_SIZE = { columns: 512, rows: 256 }

export const STORE_KEY = 'isOn'
