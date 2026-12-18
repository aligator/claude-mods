import type { EngineInterface } from 'claude-code'

import type { PetAnimation, Playback } from '../../types'
import { IDLE_BOB_MS, LIMITS, SPEECH_MS, STROLL_MS } from '../config'
import { playDuration } from '../domain/animation'
import { isShownAt } from '../domain/places'
import { getPlayback, getSettings, getSpeech, nextStep, setFrame, setPlayback, setSpeech } from './state'

let lastStrollAt = 0

export async function play($: EngineInterface, animation: PetAnimation): Promise<void> {
  const startedAt = await $.clock.now()
  await setPlayback($, { animation, startedAt, endsAt: startedAt + playDuration(animation) })
  await setFrame($, 0)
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
  const showing = current && now < current.endsAt ? current : null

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
