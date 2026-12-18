import type { Moment, MomentKind } from '../../types'
import { LIMITS } from '../config'

/** Moments the pet answers at once, whatever it showed a moment ago. */
const URGENT: ReadonlySet<MomentKind> = new Set(['greeting', 'trouble', 'petted', 'fed'])

/** The input fields that say best what a tool call is about, in order of preference. */
const TELLING_FIELDS = ['description', 'command', 'file_path', 'path', 'pattern', 'query', 'url', 'prompt']

const clip = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, LIMITS.detail)

/** Moments that last: an animation for one plays on until the moment is over. */
const LASTING: ReadonlySet<MomentKind> = new Set(['listening', 'working', 'sleeping'])

/** Moments of one turn: the pet listening, then watching the work. */
const TURN: ReadonlySet<MomentKind> = new Set(['listening', 'working'])

export const isUrgent = (moment: Moment) => URGENT.has(moment.kind)
export const isLasting = (kind: MomentKind) => LASTING.has(kind)
export const isOfTurn = (kind: MomentKind) => TURN.has(kind)

/** Whether an animation held for a `held` moment still fits a moment of `kind`. */
export function lastsThrough(held: MomentKind, kind: MomentKind): boolean {
  return held === kind || (isOfTurn(held) && isOfTurn(kind))
}

/** Two moments with one key look alike: a calm one of the same key asks for nothing new. */
export function momentKey(moment: Moment): string {
  return moment.kind === 'working' ? `working:${moment.detail.split(':')[0]}` : moment.kind
}

export function greeting(): Moment {
  return { kind: 'greeting', detail: 'A new session starts.' }
}

export function listening(prompt: string): Moment {
  return { kind: 'listening', detail: clip(`The user asks: ${prompt}`) }
}

export function working(tool: string, input: unknown): Moment {
  const fields = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const telling = TELLING_FIELDS.map(field => fields[field]).find(value => typeof value === 'string')

  return { kind: 'working', detail: clip(`${tool}: ${telling ?? ''}`) }
}

export function trouble(tool: string, error: string | undefined): Moment {
  return { kind: 'trouble', detail: clip(`${tool} failed: ${error ?? ''}`) }
}

export function done(answer: string, durationMs: number): Moment {
  return { kind: 'done', detail: clip(`Finished after ${Math.round(durationMs / 1000)}s: ${answer}`) }
}

export function petted(): Moment {
  return { kind: 'petted', detail: 'The user pats the pet.' }
}

export function fed(): Moment {
  return { kind: 'fed', detail: 'The user feeds the pet a treat.' }
}

export function sleeping(): Moment {
  return { kind: 'sleeping', detail: 'Nothing has happened for a while.' }
}
