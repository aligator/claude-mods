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
export const DEFAULT_PERSONALITY = 'curious, a little cheeky, always cheering the user on'

/** Store keys: the person's settings, and the profile an earlier version kept. */
export const SETTINGS_KEY = 'settings'
export const LEGACY_PROFILE_KEY = 'profile'

/** The animation cache: how many animations a pet keeps. */
export const MAX_CACHED_ANIMATIONS = 24
/** How many animations each kind of moment gets before the pet stops drawing new ones for it. */
export const PER_MOMENT = 3
/** A full kind of moment gets one fresh animation, in place of its most played, at most this often. */
export const REFRESH_EVERY_MS = 15 * 60_000

/** Choosing is small and frequent; drawing a new animation is rare and worth more. */
export const REMARK_MODEL = 'haiku'
export const GENERATE_MODEL = 'sonnet'
/** A whole figure with its walk cycle is a long answer. */
export const DESIGN_TIMEOUT_MS = 120_000
export const MODEL_TIMEOUT_MS = 45_000

/** How often a calm change of context may ask for a new animation. */
export const DIRECT_COOLDOWN_MS = 5_000
/** The least share of the figure that must change from frame to frame, on average. */
export const MIN_MOTION = 0.08
/** A drawing too still to see is asked for this many times in all. */
export const GENERATE_ATTEMPTS = 2

/** Now and then, while nothing happens, the pet plays a cached animation: no model call. */
export const FIDGET_MIN_MS = 30_000
export const FIDGET_MAX_MS = 90_000
/** An animation held while its moment lasts ends after this at the latest. */
export const HOLD_MAX_MS = 10 * 60_000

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
