import type { EngineInterface } from 'claude-code'

import type { ActivePet, CatalogEntry, Moment, MomentKind, PetAnimation } from '../../types'
import {
  DIRECT_COOLDOWN_MS,
  GENERATE_ATTEMPTS,
  GENERATE_MODEL,
  MIN_MOTION,
  MODEL_TIMEOUT_MS,
  SELECT_MODEL,
  SLEEP_AFTER_MS,
} from '../config'
import { motionOf, parseAnimation } from '../domain/animation'
import { play, releaseHold, say } from '../stage/player'
import { getActivePet, getPlayback, getSettings } from '../stage/state'
import { addAnimation, loadAnimation, readCatalog, useAnimation } from '../storage/animations'
import { fidgetDelay, pickFidget } from './fidgets'
import { isLasting, isOfTurn, isUrgent, lastsThrough, momentKey, sleeping } from './moments'
import {
  ANIMATION_SCHEMA,
  SELECTION_SCHEMA,
  generationPrompt,
  generationSystem,
  parseReply,
  selectionPrompt,
  selectionSystem,
  toSelection,
  tooStill,
} from './prompts'
import type { Selection } from './prompts'

/**
 * The director turns moments into animations: for each moment worth it, the
 * selector picks a cached animation or briefs a new one, and the generator
 * draws that from the pet's base figure. One direction runs at a time; a
 * moment that comes meanwhile waits, and a newer one replaces it. An
 * animation for a lasting moment (a turn at work, sleep) plays on until the
 * moment is over; while nothing happens the pet fidgets with what it has.
 */

let isDirecting = false
let waiting: Moment | undefined
let lastKey = ''
let lastDirectedAt = 0
let lastActivityAt = 0
let lastPlayedId = ''
let nextFidgetAt = 0
let isAsleep = false
let isTurnActive = false

/** Tells the director what is going on now; it decides whether to answer. */
export async function noteMoment($: EngineInterface, moment: Moment): Promise<void> {
  const now = await $.clock.now()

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

  const catalog = await readCatalog($, pet.dir)
  const choices = catalog.filter(entry => entry.id !== lastPlayedId)
  const selection = await select($, pet, moment, choices, catalog.length)

  if (!selection) {
    return
  }

  const animation = await animationFor($, pet, moment, selection, choices)

  if (animation) {
    lastPlayedId = animation.id
    const holds = isLasting(moment.kind) && isStillLasting(moment.kind)
    await play($, animation, holds ? moment.kind : undefined)
  }

  if (selection.say && Math.random() * 100 < chattiness) {
    await say($, selection.say)
  }
}

async function animationFor(
  $: EngineInterface,
  pet: ActivePet,
  moment: Moment,
  selection: Selection,
  choices: readonly CatalogEntry[],
): Promise<PetAnimation | undefined> {
  const now = await $.clock.now()
  const isChoice = choices.some(entry => entry.id === selection.id)
  const cached =
    selection.action === 'reuse' && isChoice ? await useAnimation($, pet.dir, selection.id, now) : undefined

  if (cached) {
    return cached
  }

  const brief = selection.brief || `React to this moment: ${moment.detail}`
  const created = await generate($, pet, brief, moment)

  if (created) {
    await addAnimation($, pet.dir, created, now)
  }

  return created
}

async function select(
  $: EngineInterface,
  pet: ActivePet,
  moment: Moment,
  choices: readonly CatalogEntry[],
  cached: number,
): Promise<Selection | undefined> {
  const reply = await $.model.complete({
    model: SELECT_MODEL,
    system: selectionSystem(pet.figure),
    prompt: selectionPrompt(moment, choices, cached),
    schema: SELECTION_SCHEMA,
    maxTokens: 300,
    timeoutMs: MODEL_TIMEOUT_MS,
  })

  return reply.isAnswered ? toSelection(parseReply(reply.text)) : undefined
}

/** Draws an animation; one that barely moves is asked for again, then dropped. */
async function generate(
  $: EngineInterface,
  pet: ActivePet,
  brief: string,
  moment: Moment,
): Promise<PetAnimation | undefined> {
  let feedback = ''

  for (let attempt = 0; attempt < GENERATE_ATTEMPTS; attempt += 1) {
    const reply = await $.model.complete({
      model: GENERATE_MODEL,
      system: generationSystem(pet.figure),
      prompt: generationPrompt(pet.figure, brief, moment) + feedback,
      schema: ANIMATION_SCHEMA,
      maxTokens: 4_000,
      timeoutMs: MODEL_TIMEOUT_MS,
    })
    const animation = reply.isAnswered
      ? parseAnimation(parseReply(reply.text), pet.figure, await $.clock.now())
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
