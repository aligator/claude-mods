import type { EngineInterface } from 'claude-code'

import type { MomentKind, PetAnimation, Playback } from '../../types'
import { HOLD_MAX_MS, IDLE_BOB_MS, LIMITS, SPEECH_MS, STROLL_MS } from '../config'
import { playDuration } from '../domain/animation'
import { isShownAt } from '../domain/places'
import { getPlayback, getSettings, getSpeech, nextStep, setFrame, setPlayback, setSpeech } from './state'

let lastStrollAt = 0

/** Plays an animation once through its loops, or on while the `heldFor` moment lasts. */
export async function play($: EngineInterface, animation: PetAnimation, heldFor?: MomentKind): Promise<void> {
  const startedAt = await $.clock.now()
  const endsAt = startedAt + playDuration(animation)
  await setPlayback($, heldFor ? { animation, startedAt, endsAt, heldFor } : { animation, startedAt, endsAt })
  await setFrame($, 0)
}

/** Lets a held animation end once its loops are through. */
export async function releaseHold($: EngineInterface): Promise<void> {
  const current = await getPlayback($)

  if (current?.heldFor) {
    const { heldFor: _released, ...rest } = current
    await setPlayback($, rest)
  }
}

function isShowing(current: Playback, now: number): boolean {
  return now < current.endsAt || (current.heldFor !== undefined && now - current.startedAt < HOLD_MAX_MS)
}

export async function say($: EngineInterface, text: string): Promise<void> {
  const until = (await $.clock.now()) + SPEECH_MS
  await setSpeech($, { text: text.slice(0, LIMITS.speech), until })
}

/** Which frame shows at `now`: the animation's, or the idle bob's phase. */
export function frameAt(current: Playback | null, now: number): number {
  if (current) {
    const elapsed = now - current.startedAt

    return Math.floor((elapsed * current.animation.fps) / 1000) % current.animation.frames.length
  }

  return Math.floor(now / IDLE_BOB_MS) % 2
}

/**
 * One beat of the clock: ends a finished animation or speech, moves the frame
 * on, and walks the pet a step where it strolls in the background.
 */
export async function beat($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  const current = await getPlayback($)
  const showing = current && isShowing(current, now) ? current : null

  if (current && !showing) {
    await setPlayback($, null)
  }

  const said = await getSpeech($)

  if (said && now >= said.until) {
    await setSpeech($, null)
  }

  await setFrame($, frameAt(showing, now))

  if (isShownAt(await getSettings($), 'underlay') && now - lastStrollAt >= STROLL_MS) {
    lastStrollAt = now
    await nextStep($)
  }
}
