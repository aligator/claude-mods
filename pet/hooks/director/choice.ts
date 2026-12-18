import type { CatalogEntry, MomentKind } from '../../types'
import { FIDGET_MAX_MS, FIDGET_MIN_MS } from '../config'

/**
 * Choosing from the cache, with no model: an animation drawn for the kind of
 * moment at hand, not the one just played while there is another; and
 * fidgets, now and then while nothing happens, from the calm kinds only.
 */

const FIDGET_MOMENTS: ReadonlySet<MomentKind> = new Set(['greeting', 'listening', 'done', 'petted', 'fed'])

function pickOne<T>(items: readonly T[], random: () => number): T | undefined {
  return items[Math.floor(random() * items.length)]
}

export function pickFor(
  catalog: readonly CatalogEntry[],
  kind: MomentKind,
  lastPlayedId: string,
  random = Math.random,
): CatalogEntry | undefined {
  const fitting = catalog.filter(entry => entry.moment === kind)
  const fresh = fitting.filter(entry => entry.id !== lastPlayedId)

  return pickOne(fresh.length > 0 ? fresh : fitting, random)
}

/** The animation played most among `entries`: the first to make way for a fresh one. */
export function mostPlayed(entries: readonly CatalogEntry[]): CatalogEntry | undefined {
  return [...entries].sort((one, other) => other.uses - one.uses || one.lastUsedAt - other.lastUsedAt)[0]
}

export function fidgetDelay(random = Math.random): number {
  return FIDGET_MIN_MS + random() * (FIDGET_MAX_MS - FIDGET_MIN_MS)
}

export function pickFidget(
  catalog: readonly CatalogEntry[],
  lastPlayedId: string,
  random = Math.random,
): CatalogEntry | undefined {
  return pickOne(
    catalog.filter(entry => entry.id !== lastPlayedId && FIDGET_MOMENTS.has(entry.moment)),
    random,
  )
}
