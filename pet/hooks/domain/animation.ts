import type { CatalogEntry, Grid, Palette, PetAnimation, PetFigure } from '../../types'
import { LIMITS, PLAY_MAX_MS, PLAY_MIN_MS } from '../config'
import { cleanPalette, normalizeGrid, sizeOf } from './pixels'

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter(item => typeof item === 'string') : []

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'animation'
  )
}

function suffix(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(3))

  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

/** Extra colors as the model lists them (`[{ key, color }]`), clear of the figure's keys. */
function extraPalette(raw: unknown, figure: PetFigure): Palette {
  const pairs = Array.isArray(raw)
    ? raw.map(item => [(item as { key?: unknown })?.key, (item as { color?: unknown })?.color])
    : []
  const fresh = pairs.filter(([key]) => typeof key === 'string' && !(key in figure.palette))

  return cleanPalette(Object.fromEntries(fresh), LIMITS.extraColors)
}

/**
 * An animation of the figure from a generator's raw answer, every frame held
 * to the figure's size and palette; undefined when nothing drawable is left.
 */
export function parseAnimation(raw: unknown, figure: PetFigure, now: number): PetAnimation | undefined {
  if (typeof raw !== 'object' || raw === null) {
    return undefined
  }

  const answer = raw as Record<string, unknown>
  const description = typeof answer.description === 'string' ? answer.description.trim() : ''
  const palette = extraPalette(answer.extraColors, figure)
  const keys = { ...figure.palette, ...palette }
  const size = sizeOf(figure)
  const frames = (Array.isArray(answer.frames) ? answer.frames : [])
    .slice(0, LIMITS.frames)
    .map(frame => normalizeGrid(frame, size, keys))
    .filter(frame => frame.some(row => /[^.]/.test(row)))

  if (!description || frames.length === 0) {
    return undefined
  }

  return {
    id: `${slug(description)}-${suffix()}`,
    description: description.slice(0, 200),
    tags: strings(answer.tags).map(tag => tag.toLowerCase().slice(0, 24)).slice(0, 8),
    fps: clamp(answer.fps, 1, LIMITS.fps, 3),
    loops: clamp(answer.loops, 1, LIMITS.loops, 2),
    palette,
    frames,
    createdAt: now,
  }
}

/** How long one play of the animation lasts on screen. */
export function playDuration(animation: PetAnimation): number {
  const once = (animation.frames.length / animation.fps) * 1000

  return Math.min(PLAY_MAX_MS, Math.max(PLAY_MIN_MS, once * animation.loops))
}

export function toEntry(animation: PetAnimation, uses: number, lastUsedAt: number): CatalogEntry {
  const { id, description, tags } = animation

  return { id, description, tags, uses, lastUsedAt }
}

/** The entry to evict first: the least used, then the longest unused. */
export function leastValuable(entries: readonly CatalogEntry[]): CatalogEntry | undefined {
  return [...entries].sort((one, other) => one.uses - other.uses || one.lastUsedAt - other.lastUsedAt)[0]
}

/**
 * How much an animation moves: the cells that change from each frame to the
 * next around its loop, on average, as a share of the figure's drawn pixels.
 * A single frame is a pose, measured against the figure itself.
 */
export function motionOf(frames: readonly Grid[], figure: Grid): number {
  const loop = frames.length > 1 ? frames : [figure, ...frames]
  const drawn = figure.join('').replace(/\./g, '').length
  const changes = loop.map((frame, index) => changedCells(frame, loop[(index + 1) % loop.length] ?? frame))
  const average = changes.reduce((sum, count) => sum + count, 0) / Math.max(1, changes.length)

  return average / Math.max(1, drawn)
}

function changedCells(from: Grid, to: Grid): number {
  return from.reduce(
    (count, row, y) => count + [...row].filter((cell, x) => cell !== (to[y] ?? '')[x]).length,
    0,
  )
}
