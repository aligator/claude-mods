import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { ActivePet, DialogState, PetSettings, PetSpeech, Playback } from '../../types'
import { DEFAULT_SETTINGS } from '../config'

/**
 * The session's state, and its one owner: every other module reads and writes
 * it through these functions. A read while drawing subscribes the drawing, so a
 * write draws it again.
 */

const activePet = atom({ plugin: 'pet', key: 'active' } as const, null)
// A value outlives a reload: change a tag when its type changes, so an earlier
// version's value reads as the initial one instead of a wrong shape.
const settings = atom({ plugin: 'pet', key: 'settings' } as const, DEFAULT_SETTINGS, { shape: 'settings-4' })
const playback = atom({ plugin: 'pet', key: 'playback' } as const, null)
const frame = atom({ plugin: 'pet', key: 'frame' } as const, 0)
const speech = atom({ plugin: 'pet', key: 'speech' } as const, null)
const dialog = atom({ plugin: 'pet', key: 'dialog' } as const, null, { shape: 'dialog-6' })
const step = atom({ plugin: 'pet', key: 'step' } as const, 0)

export function getActivePet($: EngineInterface): Promise<ActivePet | null> {
  return read($, activePet)
}

export async function setActivePet($: EngineInterface, pet: ActivePet): Promise<void> {
  await update($, activePet, () => pet)
}

export function getSettings($: EngineInterface): Promise<PetSettings> {
  return read($, settings)
}

export async function updateSettings(
  $: EngineInterface,
  change: (old: PetSettings) => PetSettings,
): Promise<PetSettings> {
  await update($, settings, change)

  return read($, settings)
}

export function getPlayback($: EngineInterface): Promise<Playback | null> {
  return read($, playback)
}

export async function setPlayback($: EngineInterface, next: Playback | null): Promise<void> {
  await update($, playback, () => next)
}

export function getFrame($: EngineInterface): Promise<number> {
  return read($, frame)
}

/** Writes the frame only when it changes, so an unchanged beat draws nothing. */
export async function setFrame($: EngineInterface, next: number): Promise<void> {
  if (next !== (await read($, frame))) {
    await update($, frame, () => next)
  }
}

export function getSpeech($: EngineInterface): Promise<PetSpeech | null> {
  return read($, speech)
}

export async function setSpeech($: EngineInterface, next: PetSpeech | null): Promise<void> {
  await update($, speech, () => next)
}

export function getDialog($: EngineInterface): Promise<DialogState | null> {
  return read($, dialog)
}

export async function setDialog($: EngineInterface, next: DialogState | null): Promise<void> {
  await update($, dialog, () => next)
}

export function getStep($: EngineInterface): Promise<number> {
  return read($, step)
}

export async function nextStep($: EngineInterface): Promise<void> {
  await update($, step, count => (count + 1) % 1_000_000)
}
