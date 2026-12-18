import type { PetSettings } from '../types'

export const DEFAULT_SETTINGS: PetSettings = {
  activePet: 'pixel',
  chattiness: 35,
  isHidden: false,
  place: 'beside',
  strollLayer: 'behind',
}

/** The panes the mod opens: the pet's own, and its config dialog. */
export const PET_PANE = 'pet'
export const DIALOG_PANE = 'pet-config'
export const DEFAULT_PET = { name: 'Pixel', template: 'cat' } as const
export const DEFAULT_PERSONALITY = 'nysgjerrig, litt frekk, heier alltid på brukeren'

/** Store keys: the person's settings, and the profile an earlier version kept. */
export const SETTINGS_KEY = 'settings'
export const LEGACY_PROFILE_KEY = 'profile'

/** The animation cache: how many animations a pet keeps. */
export const MAX_CACHED_ANIMATIONS = 20

/** Choosing is small and frequent; drawing a new animation is rare and worth more. */
export const SELECT_MODEL = 'haiku'
export const GENERATE_MODEL = 'sonnet'
/** A whole figure with its walk cycle is a long answer. */
export const DESIGN_TIMEOUT_MS = 120_000
export const MODEL_TIMEOUT_MS = 45_000

/** How often a calm change of context may ask for a new animation. */
export const DIRECT_COOLDOWN_MS = 12_000

export const TICK_MS = 250
export const IDLE_BOB_MS = 2_000
export const STROLL_MS = 500
export const SPEECH_MS = 9_000
export const SLEEP_AFTER_MS = 5 * 60_000
export const PLAY_MIN_MS = 3_000
export const PLAY_MAX_MS = 15_000

/** Bounds a figure and a generated animation are held to. */
export const LIMITS = {
  width: 24,
  height: 20,
  frames: 8,
  walkFrames: 4,
  fps: 8,
  loops: 6,
  extraColors: 4,
  name: 20,
  personality: 300,
  look: 300,
  speech: 120,
  detail: 400,
} as const
