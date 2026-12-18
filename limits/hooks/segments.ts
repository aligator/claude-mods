import { FREE_COLOR, GLYPHS, GRADIENT } from './config'

/**
 * A bar as colored segments, nothing drawn: each used segment takes its color
 * from where it stands on the gradient, so a bar near its end runs from green
 * into red; the free ones are dim.
 */

export type Segment = { glyph: string; color: string }

function hex(channels: number[]): string {
  return `#${channels.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
}

/** The gradient's color at `share`, 0 to 1. */
export function colorAt(share: number): string {
  const at = Math.min(1, Math.max(0, share))
  const upper = GRADIENT.findIndex(stop => stop.at >= at)
  const high = GRADIENT[Math.max(0, upper)] ?? GRADIENT[GRADIENT.length - 1]
  const low = GRADIENT[Math.max(0, upper - 1)] ?? high

  if (!high || !low || high.at === low.at) {
    return hex((high ?? low)?.color ?? [0, 0, 0])
  }

  const mix = (at - low.at) / (high.at - low.at)

  return hex(low.color.map((channel, index) => channel + ((high.color[index] ?? channel) - channel) * mix))
}

/** `width` segments showing `percent` used; any use at all shows one. */
export function segments(percent: number, width: number): Segment[] {
  const share = Math.min(100, Math.max(0, percent)) / 100
  const used = share > 0 ? Math.max(1, Math.round(share * width)) : 0

  return Array.from({ length: width }, (_, index) =>
    index < used ? { glyph: GLYPHS.used, color: colorAt((index + 0.5) / width) } : { glyph: GLYPHS.free, color: FREE_COLOR },
  )
}
