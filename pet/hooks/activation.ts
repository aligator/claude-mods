import type { EngineInterface } from 'claude-code'

import type { ActivePet, PetFigure } from '../types'
import { DEFAULT_PET, LIMITS } from './config'
import { designFigure, reviseFigure } from './director/designer'
import type { Design } from './director/designer'
import { figureFromTemplate, findTemplate } from './domain/templates'
import { openPane } from './stage/places'
import { changeSettings } from './stage/settings'
import { getActivePet, setActivePet, setPlayback, updateSettings } from './stage/state'
import { clearAnimations } from './storage/animations'
import { createPet, listPets, loadPet, savePet } from './storage/pets'
import type { LoadResult } from './storage/pets'
import { loadSettings, takeLegacyProfile } from './storage/settings'

/** Changes the pet's name or personality, in its `pet.json` and on screen; blanks keep what was. */
export async function editFigure(
  $: EngineInterface,
  pet: ActivePet,
  change: Partial<Pick<PetFigure, 'name' | 'personality' | 'facing'>>,
): Promise<ActivePet> {
  const name = change.name?.trim().slice(0, LIMITS.name) || pet.figure.name
  const personality = change.personality?.trim().slice(0, LIMITS.personality) || pet.figure.personality
  const facing = change.facing ?? pet.figure.facing
  const changed = { ...pet, figure: { ...pet.figure, name, personality, ...(facing ? { facing } : {}) } }
  await savePet($, changed)
  await setActivePet($, changed)

  return changed
}

/**
 * The pet drawn anew from what the person now says it looks like, keeping its
 * name and personality. Its cached animations were drawn from the old figure,
 * so they go. Says why when no figure could be drawn.
 */
export async function redrawPet(
  $: EngineInterface,
  pet: ActivePet,
  look: string,
): Promise<LoadResult> {
  return applyDesign($, pet, await designFigure($, pet.figure.name, look, pet.figure.personality))
}

/**
 * The pet's own drawing adjusted as `change` says, the rest of it kept, its
 * name and personality too; its animations go, as after any redraw.
 */
export async function revisePet($: EngineInterface, pet: ActivePet, change: string): Promise<LoadResult> {
  return applyDesign($, pet, await reviseFigure($, pet.figure, change))
}

/** Takes a drawing's look, view, colors and pixels for the pet, keeping who it is. */
async function applyDesign($: EngineInterface, pet: ActivePet, design: Design): Promise<LoadResult> {
  if ('error' in design) {
    return design
  }

  const { look: drawnLook, facing, palette, pixels, walk } = design.figure
  const changed = { ...pet, figure: { ...pet.figure, look: drawnLook, facing, palette, pixels, walk } }
  await savePet($, changed)
  await clearAnimations($, pet.dir)

  if ((await getActivePet($))?.slug === pet.slug) {
    await setActivePet($, changed)
    await setPlayback($, null)
  }

  return { pet: changed }
}

/** The pet drawn again from the description it has, or why it cannot be. */
export async function redrawFromLook($: EngineInterface, pet: ActivePet): Promise<LoadResult> {
  return pet.figure.look ? redrawPet($, pet, pet.figure.look) : { error: NO_LOOK }
}

export const NO_LOOK = 'has no description; give it one with /pet look <look>'

/**
 * Every pet drawn again from its description, one after another; a pet with
 * none is left as it is. Answers which were redrawn and which could not be.
 */
export async function regenerateAll($: EngineInterface): Promise<{ redrawn: string[]; failed: string[] }> {
  const redrawn: string[] = []
  const failed: string[] = []

  for (const slug of await listPets($)) {
    const loaded = await loadPet($, slug)
    const result = 'pet' in loaded ? await redrawFromLook($, loaded.pet) : loaded
    const label = 'pet' in loaded ? loaded.pet.figure.name : slug

    if ('error' in result) {
      failed.push(`${label} (${result.error})`)
    } else {
      redrawn.push(label)
    }
  }

  return { redrawn, failed }
}

/**
 * A new pet drawn from what the person says it looks like, and switched to;
 * or why none could be drawn. Takes as long as a drawing does.
 */
export async function designPet($: EngineInterface, name: string, look: string): Promise<LoadResult> {
  const design = await designFigure($, name, look)

  if ('error' in design) {
    return design
  }

  const pet = await createPet($, design.figure)
  await activate($, pet)

  return { pet }
}

export async function activate($: EngineInterface, pet: ActivePet): Promise<void> {
  await setActivePet($, pet)
  await setPlayback($, null)
  await openPane($, await changeSettings($, old => ({ ...old, activePet: pet.slug })))
}

/** A pet carried over from 0.1, which kept one in the store, else the default one. */
async function firstPet($: EngineInterface): Promise<ActivePet> {
  const legacy = await takeLegacyProfile($)
  const template = findTemplate(legacy?.species ?? '') ?? DEFAULT_PET.template

  if (legacy) {
    await changeSettings($, old => ({
      ...old,
      chattiness: legacy.chattiness ?? old.chattiness,
      isHidden: legacy.isHidden ?? old.isHidden,
    }))
  }

  return createPet($, figureFromTemplate(legacy?.name ?? DEFAULT_PET.name, template, legacy?.personality))
}

/**
 * Loads the settings and the pet they name: else any pet there is, else a
 * first one. A broken `pet.json` is said, and another pet steps in.
 */
export async function startPets($: EngineInterface): Promise<void> {
  const stored = await loadSettings($)
  await updateSettings($, () => stored)
  const loaded = await loadPet($, stored.activePet)

  if ('pet' in loaded) {
    await activate($, loaded.pet)

    return
  }

  const slugs = await listPets($)

  if (slugs.includes(stored.activePet)) {
    $.ui.toast(`pet: ${loaded.error}`)
  }

  const fallbacks = await Promise.all(slugs.filter(slug => slug !== stored.activePet).map(slug => loadPet($, slug)))
  const fallback = fallbacks.find(result => 'pet' in result)

  await activate($, fallback && 'pet' in fallback ? fallback.pet : await firstPet($))
}
