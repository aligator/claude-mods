import type { EngineInterface } from 'claude-code'

import type { ActivePet, CatalogEntry, Moment, MomentKind, PetAnimation } from '../../types'
import {
  DIRECT_COOLDOWN_MS,
  GENERATE_ATTEMPTS,
  GENERATE_MODEL,
  MIN_MOTION,
  MODEL_TIMEOUT_MS,
  PER_MOMENT,
  REFRESH_EVERY_MS,
  REMARK_MODEL,
  SLEEP_AFTER_MS,
} from '../config'
import { motionOf, parseAnimation } from '../domain/animation'
import { play, releaseHold, say } from '../stage/player'
import { getActivePet, getPlayback, getSettings } from '../stage/state'
import { addAnimation, deleteAnimation, loadAnimation, readCatalog, useAnimation } from '../storage/animations'
import { fidgetDelay, mostPlayed, pickFidget, pickFor } from './choice'
import { isLasting, isOfTurn, isUrgent, lastsThrough, momentKey, sleeping } from './moments'
import {
  ANIMATION_SCHEMA,
  REMARK_SCHEMA,
  generationPrompt,
  generationSystem,
  parseReply,
  remarkPrompt,
  remarkSystem,
  tooStill,
} from './prompts'

/**
 * The director answers each moment with an animation drawn for its kind,
 * chosen from the cache with no model; a new one is drawn from what is going
 * on, the pet and its character. A kind with fewer than `PER_MOMENT` animations
 * gets a new one drawn in the background, one drawing at a time, and a kind
 * with none plays it as soon as it is drawn. A full kind is refreshed now and then: a
 * new drawing replaces its most played animation. An animation for a lasting
 * moment (a turn at work, sleep) plays on until the moment is over; while
 * nothing happens the pet fidgets with what it has. A remark is asked for
 * only when the pet's chattiness says it speaks.
 */

let isDirecting = false
let isDrawing = false
let waiting: Moment | undefined
let lastKey = ''
let lastKind: MomentKind | undefined
let lastDirectedAt = 0
let lastActivityAt = 0
let lastRefreshAt = 0
let lastPlayedId = ''
let nextFidgetAt = 0
let isAsleep = false
let isTurnActive = false

/** Tells the director what is going on now; it decides whether to answer. */
export async function noteMoment($: EngineInterface, moment: Moment): Promise<void> {
  const now = await $.clock.now()
  lastKind = moment.kind

  if (moment.kind !== 'sleeping') {
    lastActivityAt = now
    isAsleep = false
  }

  if (isOfTurn(moment.kind)) {
    isTurnActive = true
  }

  await endHoldUnlessFor($, moment.kind)

  const isCalmRepeat = momentKey(moment) === lastKey || now - lastDirectedAt < DIRECT_COOLDOWN_MS

  if (!isUrgent(moment) && isCalmRepeat) {
    return
  }

  waiting = moment

  if (!isDirecting) {
    isDirecting = true
    $.clock.after(0, () => void directWaiting($))
  }
}

/** The turn is over, answered or not: what it held lets go. */
export async function endTurn($: EngineInterface): Promise<void> {
  isTurnActive = false
  await endHoldUnlessFor($, 'done')
}

/** Each beat: sends the pet to sleep once nothing has happened for a while, or lets it fidget. */
export async function checkIdle($: EngineInterface): Promise<void> {
  const now = await $.clock.now()

  if (!isAsleep && lastActivityAt > 0 && now - lastActivityAt > SLEEP_AFTER_MS) {
    isAsleep = true
    await noteMoment($, sleeping())

    return
  }

  await fidget($, now)
}

async function endHoldUnlessFor($: EngineInterface, kind: MomentKind): Promise<void> {
  const current = await getPlayback($)

  if (current?.heldFor && !lastsThrough(current.heldFor, kind)) {
    await releaseHold($)
  }
}

/** Whether a lasting moment of `kind` is still going on, so its animation may hold. */
function isStillLasting(kind: MomentKind): boolean {
  return kind === 'sleeping' ? isAsleep : isOfTurn(kind) && isTurnActive
}

async function show($: EngineInterface, animation: PetAnimation): Promise<void> {
  lastPlayedId = animation.id
  const holds = isLasting(animation.moment) && isStillLasting(animation.moment)
  await play($, animation, holds ? animation.moment : undefined)
}

async function fidget($: EngineInterface, now: number): Promise<void> {
  if (nextFidgetAt === 0 || now < nextFidgetAt) {
    nextFidgetAt ||= now + fidgetDelay()

    return
  }

  nextFidgetAt = now + fidgetDelay()

  if (isDirecting || isAsleep || isTurnActive || (await getPlayback($))) {
    return
  }

  const pet = await getActivePet($)

  if (!pet || (await getSettings($)).isHidden) {
    return
  }

  const pick = pickFidget(await readCatalog($, pet.dir), lastPlayedId)
  const animation = pick ? await loadAnimation($, pet.dir, pick.id) : undefined

  if (animation) {
    lastPlayedId = animation.id
    await play($, animation)
  }
}

async function directWaiting($: EngineInterface): Promise<void> {
  try {
    while (waiting) {
      const moment = waiting
      waiting = undefined
      lastKey = momentKey(moment)
      lastDirectedAt = await $.clock.now()
      await direct($, moment)
    }
  } finally {
    isDirecting = false
  }
}

async function direct($: EngineInterface, moment: Moment): Promise<void> {
  const pet = await getActivePet($)
  const { isHidden, chattiness } = await getSettings($)

  if (!pet || isHidden) {
    return
  }

  const now = await $.clock.now()
  const catalog = await readCatalog($, pet.dir)
  const fitting = catalog.filter(entry => entry.moment === moment.kind)
  const pick = pickFor(catalog, moment.kind, lastPlayedId)
  const animation = pick ? await useAnimation($, pet.dir, pick.id, now) : undefined

  if (animation) {
    await show($, animation)
  }

  if (fitting.length < PER_MOMENT) {
    void drawFor($, pet, moment, fitting, { playsWhenDrawn: !animation })
  } else if (now - lastRefreshAt >= REFRESH_EVERY_MS && !isDrawing) {
    lastRefreshAt = now
    void drawFor($, pet, moment, fitting, { replaces: mostPlayed(fitting) })
  }

  if (Math.random() * 100 < chattiness) {
    void remark($, pet, moment)
  }
}

/**
 * Draws one more animation for the moment's kind and caches it, in place of
 * `replaces` when given; plays it when the pet had none to show.
 */
async function drawFor(
  $: EngineInterface,
  pet: ActivePet,
  moment: Moment,
  existing: readonly CatalogEntry[],
  options: { playsWhenDrawn?: boolean; replaces?: CatalogEntry },
): Promise<void> {
  if (isDrawing) {
    return
  }

  isDrawing = true

  try {
    const animation = await generate($, pet, moment, existing)

    if (!animation) {
      return
    }

    if (options.replaces) {
      await deleteAnimation($, pet.dir, options.replaces.id)
    }

    await addAnimation($, pet.dir, animation, await $.clock.now())
    const isStillShown = (await getActivePet($))?.dir === pet.dir && lastKind === moment.kind

    if (options.playsWhenDrawn && isStillShown && !(await getPlayback($))) {
      await show($, animation)
    }
  } finally {
    isDrawing = false
  }
}

async function remark($: EngineInterface, pet: ActivePet, moment: Moment): Promise<void> {
  const reply = await $.model.complete({
    model: REMARK_MODEL,
    system: remarkSystem(pet.figure),
    prompt: remarkPrompt(moment),
    schema: REMARK_SCHEMA,
    maxTokens: 100,
    timeoutMs: MODEL_TIMEOUT_MS,
  })
  const answer = reply.isAnswered ? (parseReply(reply.text) as { say?: unknown } | undefined) : undefined
  const text = typeof answer?.say === 'string' ? answer.say.trim() : ''

  if (text) {
    await say($, text)
  }
}

/** Draws an animation for the moment; one that barely moves is asked for again, then dropped. */
async function generate(
  $: EngineInterface,
  pet: ActivePet,
  moment: Moment,
  existing: readonly CatalogEntry[],
): Promise<PetAnimation | undefined> {
  let feedback = ''

  for (let attempt = 0; attempt < GENERATE_ATTEMPTS; attempt += 1) {
    const reply = await $.model.complete({
      model: GENERATE_MODEL,
      system: generationSystem(pet.figure),
      prompt: generationPrompt(pet.figure, moment, existing) + feedback,
      schema: ANIMATION_SCHEMA,
      maxTokens: 4_000,
      timeoutMs: MODEL_TIMEOUT_MS,
    })
    const animation = reply.isAnswered
      ? parseAnimation(parseReply(reply.text), pet.figure, moment.kind, await $.clock.now())
      : undefined

    if (!animation) {
      return undefined
    }

    const motion = motionOf(animation.frames, pet.figure.pixels)

    if (motion >= MIN_MOTION) {
      return animation
    }

    feedback = tooStill(motion)
  }

  return undefined
}
