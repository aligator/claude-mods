import type { EngineInterface } from 'claude-code'

import type { PetSettings, Place } from '../../types'
import { PET_PANE } from '../config'
import { isShownAt } from '../domain/places'
import { changeSettings } from './settings'
import { getActivePet, getSettings } from './state'

/** Opens the pet's own pane where the settings show it there; titled by the pet's name. */
export async function openPane($: EngineInterface, settings: PetSettings): Promise<void> {
  if (isShownAt(settings, 'pane')) {
    const pet = await getActivePet($)
    await $.ui.open({ id: PET_PANE, title: pet?.figure.name ?? 'Pet' })
  }
}

/** Opens or closes the pet's own pane where a change of settings moved it. */
async function followPane($: EngineInterface, before: PetSettings, after: PetSettings): Promise<void> {
  const [was, is] = [isShownAt(before, 'pane'), isShownAt(after, 'pane')]

  if (is && !was) {
    await openPane($, after)
  } else if (was && !is) {
    await $.ui.close({ id: PET_PANE })
  }
}

export async function choosePlace($: EngineInterface, place: Place): Promise<PetSettings> {
  const before = await getSettings($)
  const after = await changeSettings($, old => ({ ...old, place }))
  await followPane($, before, after)

  return after
}

export async function setHidden($: EngineInterface, isHidden: boolean): Promise<PetSettings> {
  const before = await getSettings($)
  const after = await changeSettings($, old => ({ ...old, isHidden }))
  await followPane($, before, after)

  return after
}
