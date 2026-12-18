import type { EngineInterface } from 'claude-code'

import type { PetSettings } from '../../types'
import { DEFAULT_SETTINGS, LEGACY_PROFILE_KEY, SETTINGS_KEY } from '../config'
import { isPlace, isStrollLayer } from '../domain/places'

/** What version 0.1 kept in the store, before pets had folders. */
export type LegacyProfile = {
  name?: string
  species?: string
  personality?: string
  chattiness?: number
  isHidden?: boolean
}

export async function loadSettings($: EngineInterface): Promise<PetSettings> {
  const stored = (await $.store.get(SETTINGS_KEY)) as (Partial<PetSettings> & { places?: unknown }) | undefined
  const { places, ...rest } = stored ?? {}
  // 0.3 kept a list of places; its first one carries over.
  const wanted = [rest.place, ...(Array.isArray(places) ? places : [])]
  const place = wanted.find(value => typeof value === 'string' && isPlace(value)) ?? DEFAULT_SETTINGS.place

  const strollLayer =
    typeof rest.strollLayer === 'string' && isStrollLayer(rest.strollLayer) ? rest.strollLayer : DEFAULT_SETTINGS.strollLayer

  return { ...DEFAULT_SETTINGS, ...rest, place, strollLayer }
}

export async function saveSettings($: EngineInterface, settings: PetSettings): Promise<void> {
  await $.store.set(SETTINGS_KEY, settings)
}

/** The 0.1 profile, once: reading it removes it. */
export async function takeLegacyProfile($: EngineInterface): Promise<LegacyProfile | undefined> {
  const legacy = (await $.store.get(LEGACY_PROFILE_KEY)) as LegacyProfile | undefined

  if (legacy !== undefined) {
    await $.store.delete(LEGACY_PROFILE_KEY)
  }

  return legacy
}
