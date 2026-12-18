import { FLICKER, GLYPHS, SPEED, TRAIL } from './config'

/**
 * The rain as numbers, nothing drawn: one drop per column falling at its own
 * speed with a trail behind its head, over a field of glyphs that flicker.
 * It changes in place, frame after frame, as a background that redraws ten
 * times a second should not make garbage of every cell.
 */

export type Random = () => number

type Drop = { head: number; speed: number; length: number }

export type Rain = {
  columns: number
  rows: number
  /** A code point for every cell, row-major. */
  glyphs: Uint32Array
  drops: Drop[]
}

function glyph(random: Random): number {
  return GLYPHS[Math.floor(random() * GLYPHS.length)] ?? 0x30
}

/** A drop starting somewhere above the window, so columns do not fall in step. */
function newDrop(rows: number, random: Random): Drop {
  const longest = Math.max(TRAIL.min + 1, Math.floor(rows * TRAIL.maxShare))

  return {
    head: -Math.floor(random() * rows * 1.5),
    speed: SPEED.min + random() * (SPEED.max - SPEED.min),
    length: TRAIL.min + Math.floor(random() * (longest - TRAIL.min)),
  }
}

export function createRain(columns: number, rows: number, random: Random = Math.random): Rain {
  const glyphs = Uint32Array.from({ length: columns * rows }, () => glyph(random))
  const drops = Array.from({ length: columns }, () => newDrop(rows, random))

  // Begun mid-fall, the rain is there from the first frame.
  for (const drop of drops) {
    drop.head += Math.floor(random() * rows)
  }

  return { columns, rows, glyphs, drops }
}

/** Moves every drop on by `pace` (1 is full speed) and flickers some glyphs. */
export function advance(rain: Rain, pace: number, random: Random = Math.random): void {
  for (const [column, drop] of rain.drops.entries()) {
    drop.head += drop.speed * pace

    if (drop.head - drop.length > rain.rows) {
      rain.drops[column] = newDrop(rain.rows, random)
    }
  }

  const flickers = Math.ceil(rain.glyphs.length * FLICKER * pace)

  for (let count = 0; count < flickers; count += 1) {
    rain.glyphs[Math.floor(random() * rain.glyphs.length)] = glyph(random)
  }
}

/**
 * How far behind its column's head a cell lies, as a share of the trail: 0
 * at the head, toward 1 at its tail; undefined where no trail is.
 */
export function trailAt(rain: Rain, column: number, row: number): number | undefined {
  const drop = rain.drops[column]

  if (!drop) {
    return undefined
  }

  const behind = Math.floor(drop.head) - row

  return behind >= 0 && behind < drop.length ? behind / drop.length : undefined
}
