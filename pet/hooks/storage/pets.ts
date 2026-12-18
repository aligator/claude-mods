import type { EngineInterface } from 'claude-code'

import type { ActivePet, PetFigure, PetSummary } from '../../types'
import { parseFigure } from '../domain/pixels'
import { figurePath, petsRoot, readJson, slugify, writeJson } from './files'

export type LoadResult = { pet: ActivePet } | { error: string }

async function petDir($: EngineInterface, slug: string): Promise<string> {
  return `${await petsRoot($)}/${slug}`
}

/** The slugs of every folder under the pets root that holds a `pet.json`. */
export async function listPets($: EngineInterface): Promise<string[]> {
  const root = await petsRoot($)
  const entries = await $.fs.list(root).catch(() => [])
  const folders = entries.filter(entry => entry.kind === 'dir').map(entry => entry.name)
  const withFigure = await Promise.all(
    folders.map(async slug => ((await $.fs.exists(figurePath(`${root}/${slug}`))) ? slug : undefined)),
  )

  return withFigure.filter(slug => slug !== undefined).sort()
}

/** Every pet with its name; a folder whose `pet.json` is broken shows its folder's name. */
export async function listPetSummaries($: EngineInterface): Promise<PetSummary[]> {
  const slugs = await listPets($)
  const loaded = await Promise.all(slugs.map(slug => loadPet($, slug)))

  return slugs.map((slug, index) => {
    const result = loaded[index]

    return { slug, name: result && 'pet' in result ? result.pet.figure.name : slug }
  })
}

/**
 * The pet a person means by `query`: its name, or its folder's. A pet keeps
 * its folder when renamed, so both are asked.
 */
export async function findPet($: EngineInterface, query: string): Promise<LoadResult> {
  const wanted = query.trim().toLowerCase()
  const match = (await listPetSummaries($)).find(
    pet => pet.name.toLowerCase() === wanted || pet.slug === slugify(query),
  )

  return match ? loadPet($, match.slug) : { error: `no pet is called «${query}»` }
}

export async function loadPet($: EngineInterface, slug: string): Promise<LoadResult> {
  const dir = await petDir($, slug)
  const raw = await readJson($, figurePath(dir))

  if (raw === undefined) {
    return { error: `${figurePath(dir)} is missing or no JSON` }
  }

  const parsed = parseFigure(raw)

  return 'error' in parsed ? { error: `${figurePath(dir)}: ${parsed.error}` } : { pet: { slug, dir, figure: parsed.figure } }
}

export async function savePet($: EngineInterface, pet: ActivePet): Promise<void> {
  await writeJson($, figurePath(pet.dir), pet.figure)
}

/** A folder name for a new pet: its name's, numbered past those taken. */
async function freeSlug($: EngineInterface, name: string): Promise<string> {
  const taken = new Set(await listPets($))
  const base = slugify(name)
  let slug = base

  for (let count = 2; taken.has(slug); count += 1) {
    slug = `${base}-${count}`
  }

  return slug
}

/** A new pet, in a folder of its own named after it. */
export async function createPet($: EngineInterface, figure: PetFigure): Promise<ActivePet> {
  const slug = await freeSlug($, figure.name)
  const pet = { slug, dir: await petDir($, slug), figure }
  await savePet($, pet)

  return pet
}
