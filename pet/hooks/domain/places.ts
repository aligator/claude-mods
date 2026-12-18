import type { PetSettings, Place, StrollLayer } from '../../types'

export const PLACES: Record<Place, string> = {
  beside: 'beside the prompt',
  band: 'in the band above the prompt',
  pane: 'in its own side pane',
  reply: 'as an avatar before the replies',
  spinner: 'in the spinner line',
  underlay: 'strolling in the background',
}

export const PLACE_KEYS = Object.keys(PLACES) as Place[]

/**
 * Behind: through the whole window's blank background, hidden where text is.
 * In front: over the text, in the rows above the prompt a float may reach.
 */
export const STROLL_LAYERS: Record<StrollLayer, string> = {
  behind: 'behind the text (the whole window)',
  front: 'in front of the text (above the prompt)',
}

export function isStrollLayer(value: string): value is StrollLayer {
  return value in STROLL_LAYERS
}

export function isPlace(value: string): value is Place {
  return value in PLACES
}

/**
 * Whether the pet shows at a place. Beside the prompt needs the fullscreen
 * layout; without it the band stands in, so a pet put beside is never lost.
 */
export function isShownAt(settings: PetSettings, place: Place, isFullscreen?: boolean): boolean {
  if (settings.isHidden) {
    return false
  }

  const isBandStandingIn = place === 'band' && settings.place === 'beside' && isFullscreen === false

  return settings.place === place || isBandStandingIn
}
