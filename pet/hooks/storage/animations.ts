import type { EngineInterface } from 'claude-code'

import type { CatalogEntry, PetAnimation } from '../../types'
import { MAX_CACHED_ANIMATIONS } from '../config'
import { leastValuable, toEntry } from '../domain/animation'
import { isMomentKind } from '../domain/kinds'
import { animationPath, animationsDir, catalogPath, readJson, writeJson } from './files'

/**
 * A pet's animation cache: one immutable file per animation, and `index.json`,
 * the catalog of what is there and how often each was used. A catalog that is
 * missing or broken is rebuilt from the files, their counts starting over;
 * animations an older version drew, with no kind of moment, are dropped.
 */

type CatalogFile = { entries: CatalogEntry[] }

function isEntry(value: unknown): value is CatalogEntry {
  const entry = value as CatalogEntry

  return (
    typeof entry?.id === 'string' &&
    typeof entry.description === 'string' &&
    isMomentKind(entry.moment) &&
    typeof entry.uses === 'number' &&
    typeof entry.lastUsedAt === 'number'
  )
}

async function writeCatalog($: EngineInterface, petDir: string, entries: CatalogEntry[]): Promise<void> {
  const file: CatalogFile = { entries }
  await writeJson($, catalogPath(petDir), file)
}

async function rebuildCatalog($: EngineInterface, petDir: string): Promise<CatalogEntry[]> {
  const files = await $.fs.list(animationsDir(petDir)).catch(() => [])
  const ids = files
    .filter(file => file.kind === 'file' && file.name.endsWith('.json') && file.name !== 'index.json')
    .map(file => file.name.slice(0, -'.json'.length))
  const animations = await Promise.all(ids.map(id => loadAnimation($, petDir, id)))
  const unusable = ids.filter((_, index) => animations[index] === undefined)
  await Promise.all(unusable.map(id => $.fs.remove(animationPath(petDir, id)).catch(() => undefined)))
  const entries = animations
    .filter(animation => animation !== undefined)
    .map(animation => toEntry(animation, 0, animation.createdAt))

  if (entries.length > 0) {
    await writeCatalog($, petDir, entries)
  }

  return entries
}

export async function readCatalog($: EngineInterface, petDir: string): Promise<CatalogEntry[]> {
  const raw = (await readJson($, catalogPath(petDir))) as { entries?: unknown } | undefined

  if (!Array.isArray(raw?.entries)) {
    return rebuildCatalog($, petDir)
  }

  const entries = raw.entries.filter(isEntry)

  if (entries.length < raw.entries.length) {
    await dropStale($, petDir, raw.entries, entries)
  }

  return entries
}

async function dropStale(
  $: EngineInterface,
  petDir: string,
  all: readonly unknown[],
  kept: CatalogEntry[],
): Promise<void> {
  const keptIds = new Set(kept.map(entry => entry.id))
  const stale = all
    .map(entry => (entry as { id?: unknown })?.id)
    .filter((id): id is string => typeof id === 'string' && !keptIds.has(id))
  await Promise.all(stale.map(id => $.fs.remove(animationPath(petDir, id)).catch(() => undefined)))
  await writeCatalog($, petDir, kept)
}

export async function loadAnimation(
  $: EngineInterface,
  petDir: string,
  id: string,
): Promise<PetAnimation | undefined> {
  const raw = (await readJson($, animationPath(petDir, id))) as PetAnimation | undefined

  return raw?.id === id && isMomentKind(raw.moment) && Array.isArray(raw.frames) && raw.frames.length > 0 ? raw : undefined
}

/** Counts one more use of a cached animation and returns it. */
export async function useAnimation(
  $: EngineInterface,
  petDir: string,
  id: string,
  now: number,
): Promise<PetAnimation | undefined> {
  const [catalog, animation] = await Promise.all([readCatalog($, petDir), loadAnimation($, petDir, id)])

  if (!animation) {
    await writeCatalog($, petDir, catalog.filter(entry => entry.id !== id))

    return undefined
  }

  const counted = catalog.map(entry =>
    entry.id === id ? { ...entry, uses: entry.uses + 1, lastUsedAt: now } : entry,
  )
  await writeCatalog($, petDir, counted)

  return animation
}

/**
 * Adds a new animation, counted as used once, and evicts the least used
 * others (the longest unused first among equals) past the cache's size.
 */
export async function addAnimation(
  $: EngineInterface,
  petDir: string,
  animation: PetAnimation,
  now: number,
): Promise<void> {
  await writeJson($, animationPath(petDir, animation.id), animation)

  let others = (await readCatalog($, petDir)).filter(entry => entry.id !== animation.id)

  while (others.length >= MAX_CACHED_ANIMATIONS) {
    const evicted = leastValuable(others)

    if (!evicted) {
      break
    }

    others = others.filter(entry => entry.id !== evicted.id)
    await $.fs.remove(animationPath(petDir, evicted.id)).catch(() => undefined)
  }

  await writeCatalog($, petDir, [...others, toEntry(animation, 1, now)])
}

/** Removes one animation; a later moment that needs it draws it again. */
export async function deleteAnimation($: EngineInterface, petDir: string, id: string): Promise<void> {
  const catalog = await readCatalog($, petDir)
  await $.fs.remove(animationPath(petDir, id)).catch(() => undefined)
  await writeCatalog($, petDir, catalog.filter(entry => entry.id !== id))
}

/** Empties the cache; the next moments draw their animations afresh. */
export async function clearAnimations($: EngineInterface, petDir: string): Promise<number> {
  const catalog = await readCatalog($, petDir)
  await Promise.all(catalog.map(entry => $.fs.remove(animationPath(petDir, entry.id)).catch(() => undefined)))
  await writeCatalog($, petDir, [])

  return catalog.length
}
