import type { EngineInterface } from 'claude-code'

import type { ActivePet, DialogDrafts, PetFigure } from '../../types'
import { activate, designPet, editFigure, redrawPet } from '../activation'
import { DIALOG_PANE } from '../config'
import { noteMoment } from '../director/director'
import { fed, petted } from '../director/moments'
import { isFacing } from '../domain/facing'
import { isPlace, isStrollLayer } from '../domain/places'
import { choosePlace, setHidden } from '../stage/places'
import { changeSettings } from '../stage/settings'
import { getActivePet, getDialog, setDialog } from '../stage/state'
import { clearAnimations, deleteAnimation, readCatalog } from '../storage/animations'
import { listPetSummaries, loadPet } from '../storage/pets'

/**
 * What the config dialog's controls do. Each action changes what it changes
 * through the same modules the commands use, then reads the dialog's lists
 * from disk again, so the dialog always shows what is there.
 */

/**
 * Reads the lists again. `isFresh` also fills the name and personality fields
 * from the pet, as when the dialog opens or another pet is chosen.
 */
function draftsOf({ name, personality, look = '' }: PetFigure): Pick<DialogDrafts, 'name' | 'personality' | 'look'> {
  return { name, personality, look }
}

async function refresh($: EngineInterface, isFresh = false): Promise<void> {
  const pet = await getActivePet($)
  const current = await getDialog($)
  const [pets, catalog] = await Promise.all([listPetSummaries($), pet ? readCatalog($, pet.dir) : []])
  const kept = current?.drafts ?? { name: '', personality: '', look: '', newName: '', newLook: '' }
  const drafts = isFresh && pet ? { ...kept, ...draftsOf(pet.figure) } : kept

  await setDialog($, { pets, catalog, drafts, status: current?.status ?? null })
}

export async function openDialog($: EngineInterface): Promise<void> {
  await refresh($, true)
  const pet = await getActivePet($)
  await $.ui.open({
    id: DIALOG_PANE,
    title: `${pet?.figure.name ?? 'Pet'}: innstillinger`,
    focus: true,
    closeOnEscape: true,
    holdToasts: true,
  })
}

export async function closeDialog($: EngineInterface): Promise<void> {
  await $.ui.close({ id: DIALOG_PANE })
  await setDialog($, null)
}

/** Keeps what is typed in a field: the dialog draws each field from its draft. */
export async function typeDraft($: EngineInterface, field: keyof DialogDrafts, text: string): Promise<void> {
  const current = await getDialog($)

  if (current) {
    await setDialog($, { ...current, drafts: { ...current.drafts, [field]: text } })
  }
}

export async function pat($: EngineInterface): Promise<void> {
  await noteMoment($, petted())
}

export async function feed($: EngineInterface): Promise<void> {
  await noteMoment($, fed())
}

export async function rename($: EngineInterface, name: string): Promise<void> {
  const pet = await getActivePet($)

  if (pet) {
    await editFigure($, pet, { name })
    await refresh($, true)
  }
}

export async function describeAs($: EngineInterface, personality: string): Promise<void> {
  const pet = await getActivePet($)

  if (pet) {
    await editFigure($, pet, { personality })
    await refresh($, true)
  }
}

export async function turnTo($: EngineInterface, facing: string): Promise<void> {
  const pet = await getActivePet($)

  if (pet && isFacing(facing)) {
    await editFigure($, pet, { facing })
  }
}

export async function switchPet($: EngineInterface, slug: string): Promise<void> {
  const loaded = await loadPet($, slug)

  if ('pet' in loaded) {
    await activate($, loaded.pet)
  } else {
    $.ui.toast(`pet: ${loaded.error}`)
  }

  await refresh($, true)
}

const DRAWING = 'Tegner …'

/** Draws the active pet anew from the look field; its name and personality stay. */
export async function redrawFromDialog($: EngineInterface, look: string): Promise<void> {
  await typeDraft($, 'look', look)
  const pet = await getActivePet($)

  if (!pet || (await getDialog($))?.status === DRAWING) {
    return
  }

  if (!look.trim()) {
    await setStatus($, 'Beskriv hvordan det skal se ut.')

    return
  }

  await setStatus($, DRAWING)
  $.clock.after(0, () => void finishRedraw($, pet, look))
}

async function finishRedraw($: EngineInterface, pet: ActivePet, look: string): Promise<void> {
  const result = await redrawPet($, pet, look.trim())
  await setStatus(
    $,
    'pet' in result ? `${result.pet.figure.name} er tegnet på nytt.` : `Klarte ikke å tegne det: ${result.error}.`,
  )
  await refresh($, true)
}

async function setStatus($: EngineInterface, status: string | null): Promise<void> {
  const current = await getDialog($)

  if (current) {
    await setDialog($, { ...current, status })
  }
}

/**
 * Draws the new pet the name and look fields describe, Enter in either taking
 * its text as it stands. Drawing takes a while, so it runs apart from the key
 * press, the dialog saying so meanwhile.
 */
export async function createFromDialog(
  $: EngineInterface,
  field: 'newName' | 'newLook',
  text: string,
): Promise<void> {
  await typeDraft($, field, text)
  const current = await getDialog($)
  const { newName = '', newLook = '' } = current?.drafts ?? {}

  if (current?.status === DRAWING) {
    return
  }

  if (!newName.trim() || !newLook.trim()) {
    await setStatus($, 'Gi det både et navn og en beskrivelse av hvordan det ser ut.')

    return
  }

  await setStatus($, DRAWING)
  $.clock.after(0, () => void finishDesign($, newName, newLook))
}

async function finishDesign($: EngineInterface, name: string, look: string): Promise<void> {
  const result = await designPet($, name.trim(), look.trim())

  if ('error' in result) {
    await setStatus($, `Klarte ikke å tegne det: ${result.error}.`)

    return
  }

  const { pet } = result

  await typeDraft($, 'newName', '')
  await typeDraft($, 'newLook', '')
  await setStatus($, `${pet.figure.name} er tegnet og valgt.`)
  await refresh($, true)
}

export async function setPlace($: EngineInterface, place: string): Promise<void> {
  if (isPlace(place)) {
    await choosePlace($, place)
  }
}

export async function setStrollLayer($: EngineInterface, layer: string): Promise<void> {
  if (isStrollLayer(layer)) {
    await changeSettings($, old => ({ ...old, strollLayer: layer }))
  }
}

export async function flipHidden($: EngineInterface, isHidden: boolean): Promise<void> {
  await setHidden($, !isHidden)
}

export async function setChattiness($: EngineInterface, value: string): Promise<void> {
  await changeSettings($, old => ({ ...old, chattiness: Number(value) }))
}

export async function forgetAnimation($: EngineInterface, id: string): Promise<void> {
  const pet = await getActivePet($)

  if (pet) {
    await deleteAnimation($, pet.dir, id)
    await refresh($)
  }
}

export async function forgetAll($: EngineInterface): Promise<void> {
  const pet = await getActivePet($)

  if (pet) {
    await clearAnimations($, pet.dir)
    await refresh($)
  }
}
