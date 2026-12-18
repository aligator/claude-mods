import type { EngineInterface } from 'claude-code'

import type { ActivePet, CatalogEntry, Moment, PetAnimation } from '../../types'
import { DIRECT_COOLDOWN_MS, GENERATE_MODEL, MODEL_TIMEOUT_MS, SELECT_MODEL, SLEEP_AFTER_MS } from '../config'
import { parseAnimation } from '../domain/animation'
import { play, say } from '../stage/player'
import { getActivePet, getSettings } from '../stage/state'
import { addAnimation, readCatalog, useAnimation } from '../storage/animations'
import { isUrgent, momentKey, sleeping } from './moments'
import {
  ANIMATION_SCHEMA,
  SELECTION_SCHEMA,
  generationPrompt,
  generationSystem,
  parseReply,
  selectionPrompt,
  selectionSystem,
  toSelection,
} from './prompts'
import type { Selection } from './prompts'

/**
 * The director turns moments into animations: for each moment worth it, the
 * selector picks a cached animation or briefs a new one, and the generator
 * draws that from the pet's base figure. One direction runs at a time; a
 * moment that comes meanwhile waits, and a newer one replaces it.
 */

let isDirecting = false
let waiting: Moment | undefined
let lastKey = ''
let lastDirectedAt = 0
let lastActivityAt = 0
let isAsleep = false

/** Tells the director what is going on now; it decides whether to answer. */
export async function noteMoment($: EngineInterface, moment: Moment): Promise<void> {
  const now = await $.clock.now()

  if (moment.kind !== 'sleeping') {
    lastActivityAt = now
    isAsleep = false
  }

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

/** Sends the pet to sleep once nothing has happened for a while. */
export async function checkIdle($: EngineInterface): Promise<void> {
  const now = await $.clock.now()

  if (!isAsleep && lastActivityAt > 0 && now - lastActivityAt > SLEEP_AFTER_MS) {
    isAsleep = true
    await noteMoment($, sleeping())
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
  const selection = await select($, pet, moment, catalog)

  if (!selection) {
    return
  }

  const animation = await animationFor($, pet, moment, selection, catalog)

  if (animation) {
    await play($, animation)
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
  catalog: readonly CatalogEntry[],
): Promise<PetAnimation | undefined> {
  const now = await $.clock.now()
  const isCached = catalog.some(entry => entry.id === selection.id)
  const cached =
    selection.action === 'reuse' && isCached ? await useAnimation($, pet.dir, selection.id, now) : undefined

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
  catalog: readonly CatalogEntry[],
): Promise<Selection | undefined> {
  const reply = await $.model.complete({
    model: SELECT_MODEL,
    system: selectionSystem(pet.figure),
    prompt: selectionPrompt(moment, catalog),
    schema: SELECTION_SCHEMA,
    maxTokens: 300,
    timeoutMs: MODEL_TIMEOUT_MS,
  })

  return reply.isAnswered ? toSelection(parseReply(reply.text)) : undefined
}

async function generate(
  $: EngineInterface,
  pet: ActivePet,
  brief: string,
  moment: Moment,
): Promise<PetAnimation | undefined> {
  const reply = await $.model.complete({
    model: GENERATE_MODEL,
    system: generationSystem(pet.figure),
    prompt: generationPrompt(pet.figure, brief, moment),
    schema: ANIMATION_SCHEMA,
    maxTokens: 4_000,
    timeoutMs: MODEL_TIMEOUT_MS,
  })

  return reply.isAnswered ? parseAnimation(parseReply(reply.text), pet.figure, await $.clock.now()) : undefined
}
