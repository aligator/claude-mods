/** Colors by one-character key. `.` is never a key: it is transparent. */
export type Palette = Record<string, string>

/** A pixel grid: one string per row, one palette key per character. */
export type Grid = string[]

/** A pet's base figure: the whole of its `pet.json`. */
export type PetFigure = {
  name: string
  personality: string
  /** What the person said it looks like, when it was drawn from a description. */
  look?: string
  /** Which way it looks: it is mirrored only to walk the other way. */
  facing?: Facing
  palette: Palette
  pixels: Grid
  /** Its walk cycle, in the way it faces, frames of its own size: shown as it strolls. */
  walk?: Grid[]
}

export type Facing = 'left' | 'right' | 'front'

/** The pet in use, with the folder its config and cache live in. */
export type ActivePet = { slug: string; dir: string; figure: PetFigure }

/** One generated animation: the whole of its file in the cache folder. */
export type PetAnimation = {
  id: string
  description: string
  /** The kind of moment it was drawn for, and is played in. */
  moment: MomentKind
  fps: number
  loops: number
  /** Colors the animation adds to the figure's palette. */
  palette: Palette
  frames: Grid[]
  createdAt: number
}

/** What the cache index keeps of an animation: enough to choose and evict. */
export type CatalogEntry = {
  id: string
  description: string
  moment: MomentKind
  uses: number
  lastUsedAt: number
}

export type MomentKind =
  | 'greeting'
  | 'listening'
  | 'working'
  | 'trouble'
  | 'done'
  | 'petted'
  | 'fed'
  | 'sleeping'

/** What is going on right now, as the pet should react to it. */
export type Moment = { kind: MomentKind; detail: string }

/** Where the pet shows: one place at a time. */
export type Place = 'beside' | 'band' | 'pane' | 'reply' | 'spinner' | 'underlay'

/** Whether the strolling pet walks behind the text or in front of it. */
export type StrollLayer = 'behind' | 'front'

/** Settings of the person, not of a pet: kept in the plugin's store. */
export type PetSettings = {
  activePet: string
  chattiness: number
  isHidden: boolean
  place: Place
  strollLayer: StrollLayer
}

/** What the dialog's text fields hold while typed in: kept so a redraw does not lose it. */
export type DialogDrafts = { name: string; personality: string; look: string; newName: string; newLook: string }

/** A pet as a list shows it: its folder, and the name its `pet.json` gives it. */
export type PetSummary = { slug: string; name: string }

/** What the config dialog lists, read from disk as it opens and after each change. */
export type DialogState = {
  pets: PetSummary[]
  catalog: CatalogEntry[]
  drafts: DialogDrafts
  /** What the dialog is busy with or what went wrong, shown under the new pet's fields. */
  status: string | null
}

export type Playback = {
  animation: PetAnimation
  startedAt: number
  endsAt: number
  /** The moment it plays on through, past `endsAt`, until that moment is over. */
  heldFor?: MomentKind
}

export type PetSpeech = { text: string; until: number }

declare module 'claude-code' {
  interface PluginState {
    pet: {
      active: ActivePet | null
      settings: Shaped<PetSettings>
      playback: Playback | null
      /** The animation frame on show, or the idle bob's phase. */
      frame: number
      speech: PetSpeech | null
      /** The open config dialog's lists; null while it is closed. */
      dialog: Shaped<DialogState | null>
      /** The stroll's step in the background, counted while that place is on. */
      step: number
    }
  }
}
