import type { EngineInterface } from 'claude-code'

import type { PetSettings } from '../../types'
import { saveSettings } from '../storage/settings'
import { updateSettings } from './state'

/** Changes the settings for the drawing and keeps them in the store. */
export async function changeSettings(
  $: EngineInterface,
  change: (old: PetSettings) => PetSettings,
): Promise<PetSettings> {
  const saved = await updateSettings($, change)
  await saveSettings($, saved)

  return saved
}
