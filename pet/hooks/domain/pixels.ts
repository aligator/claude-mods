import type { Grid, Palette, PetFigure } from '../../types'
import { LIMITS } from '../config'
import { canWalk, isFacing } from './facing'

export const TRANSPARENT = '.'

const COLOR = /^#[0-9a-f]{6}$/i

/** One run of equal cells in a row of half blocks. */
export type Segment = { text: string; color?: string; backgroundColor?: string }

export type Size = { width: number; height: number }

export function sizeOf(figure: PetFigure): Size {
  return { width: figure.pixels[0]?.length ?? 0, height: figure.pixels.length }
}

export function isPaletteKey(key: string): boolean {
  return key.length === 1 && key !== TRANSPARENT && key.trim() === key
}

export function isColor(value: unknown): value is string {
  return typeof value === 'string' && COLOR.test(value)
}

/** The palette's valid entries; anything else is dropped. */
export function cleanPalette(raw: unknown, limit = Infinity): Palette {
  if (typeof raw !== 'object' || raw === null) {
    return {}
  }

  const entries = Object.entries(raw).filter(([key, color]) => isPaletteKey(key) && isColor(color))

  return Object.fromEntries(entries.slice(0, limit))
}

/**
 * A grid of exactly `size`, from rows a person or a model wrote: short rows
 * padded, long ones cut, and every character the palette lacks transparent.
 */
export function normalizeGrid(rows: unknown, size: Size, palette: Palette): Grid {
  const given = Array.isArray(rows) ? rows : []

  return Array.from({ length: size.height }, (_, index) => {
    const row = typeof given[index] === 'string' ? (given[index] as string) : ''

    return Array.from({ length: size.width }, (_, column) => {
      const key = row[column] ?? TRANSPARENT

      return key in palette ? key : TRANSPARENT
    }).join('')
  })
}

/** A figure from what a `pet.json` held, or why it is no figure. */
/** A walk cycle of frames the figure's size, or undefined with fewer than two. */
export function walkCycle(raw: unknown, size: Size, palette: Palette): Grid[] | undefined {
  const frames = (Array.isArray(raw) ? raw : [])
    .filter(frame => Array.isArray(frame) && frame.some(row => typeof row === 'string' && /[^.]/.test(row)))
    .slice(0, LIMITS.walkFrames)
    .map(frame => normalizeGrid(frame, size, palette))

  return frames.length >= 2 ? frames : undefined
}

export function parseFigure(raw: unknown): { figure: PetFigure } | { error: string } {
  if (typeof raw !== 'object' || raw === null) {
    return { error: 'pet.json is no JSON object' }
  }

  const { name, personality, look, facing, palette, pixels, walk } = raw as Record<string, unknown>
  const rows = Array.isArray(pixels) ? pixels.filter(row => typeof row === 'string') : []
  const width = Math.max(0, ...rows.map(row => row.length))
  const cleanColors = cleanPalette(palette)

  if (typeof name !== 'string' || !name.trim()) {
    return { error: 'pet.json has no "name"' }
  }

  if (rows.length === 0 || width === 0) {
    return { error: 'pet.json has no "pixels"' }
  }

  if (width > LIMITS.width || rows.length > LIMITS.height) {
    return { error: `the figure is over ${LIMITS.width} x ${LIMITS.height} pixels` }
  }

  if (Object.keys(cleanColors).length === 0) {
    return { error: 'pet.json has no "palette" of #rrggbb colors' }
  }

  const size = { width, height: rows.length }
  const cycle = canWalk(isFacing(facing) ? facing : undefined) ? walkCycle(walk, size, cleanColors) : undefined

  return {
    figure: {
      name: name.trim().slice(0, LIMITS.name),
      personality: typeof personality === 'string' ? personality.slice(0, LIMITS.personality) : '',
      ...(typeof look === 'string' && look.trim() ? { look: look.trim().slice(0, LIMITS.look) } : {}),
      ...(isFacing(facing) ? { facing } : {}),
      palette: cleanColors,
      pixels: normalizeGrid(rows, size, cleanColors),
      ...(cycle ? { walk: cycle } : {}),
    },
  }
}

/**
 * The grid two rows taller, raised or lowered by one pixel: the idle bob, and
 * a constant height for everything the pet shows.
 */
export function staged(grid: Grid, isUp: boolean): Grid {
  const blank = TRANSPARENT.repeat(grid[0]?.length ?? 0)

  return isUp ? [blank, ...grid, blank] : [blank, blank, ...grid]
}

/** The grid facing the other way. */
export function mirror(grid: Grid): Grid {
  return grid.map(row => [...row].reverse().join(''))
}

/** A block's color: transparent where three of its four pixels are, else its most frequent. */
function blockColor(block: readonly string[]): string {
  const colored = block.filter(key => key !== TRANSPARENT)

  if (colored.length < 2) {
    return TRANSPARENT
  }

  const counts = new Map<string, number>()
  colored.forEach(key => counts.set(key, (counts.get(key) ?? 0) + 1))

  return [...counts].sort((one, other) => other[1] - one[1])[0]?.[0] ?? TRANSPARENT
}

/** The grid at half size, each 2x2 block one pixel: for avatars a few rows tall. */
export function downscale(grid: Grid): Grid {
  const width = grid[0]?.length ?? 0
  const scaled: Grid = []

  for (let row = 0; row < grid.length; row += 2) {
    let line = ''

    for (let column = 0; column < width; column += 2) {
      const block = [0, 1].flatMap(down =>
        [0, 1].map(across => grid[row + down]?.[column + across] ?? TRANSPARENT),
      )
      line += blockColor(block)
    }

    scaled.push(line)
  }

  return scaled
}

function cell(top: string | undefined, bottom: string | undefined): Segment {
  if (top && bottom) {
    return { text: '▀', color: top, backgroundColor: bottom }
  }

  if (top) {
    return { text: '▀', color: top }
  }

  if (bottom) {
    return { text: '▄', color: bottom }
  }

  return { text: ' ' }
}

function merged(cells: Segment[]): Segment[] {
  return cells.reduce<Segment[]>((runs, next) => {
    const last = runs[runs.length - 1]

    if (last && last.color === next.color && last.backgroundColor === next.backgroundColor) {
      last.text += next.text
    } else {
      runs.push({ ...next })
    }

    return runs
  }, [])
}

/** The grid as text rows of half blocks, two pixels to a cell, top over bottom. */
export function rasterize(grid: Grid, palette: Palette): Segment[][] {
  const width = grid[0]?.length ?? 0
  const colorAt = (row: number, column: number) => palette[grid[row]?.[column] ?? TRANSPARENT]
  const rows: Segment[][] = []

  for (let row = 0; row < grid.length; row += 2) {
    const cells = Array.from({ length: width }, (_, column) =>
      cell(colorAt(row, column), colorAt(row + 1, column)),
    )
    rows.push(merged(cells))
  }

  return rows
}
