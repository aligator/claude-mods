import type { CatalogEntry } from '../../types'
import { FIDGET_MAX_MS, FIDGET_MIN_MS } from '../config'

/**
 * Fidgets: while nothing happens the pet now and then plays one of the
 * animations it already has, never the one it played last, nor a sleepy one
 * while awake. No model is asked.
 */

const SLEEPY = new Set(['sleep', 'sleeping', 'asleep', 'sleepy'])

export function fidgetDelay(random = Math.random): number {
  return FIDGET_MIN_MS + random() * (FIDGET_MAX_MS - FIDGET_MIN_MS)
}

export function pickFidget(
  catalog: readonly CatalogEntry[],
  lastPlayedId: string,
  random = Math.random,
): CatalogEntry | undefined {
  const awake = catalog.filter(entry => entry.id !== lastPlayedId && !entry.tags.some(tag => SLEEPY.has(tag)))

  return awake[Math.floor(random() * awake.length)]
}
