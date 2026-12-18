import type { EngineInterface } from 'claude-code'

import type { ActivePet, PetFigure } from '../types'
import { activate, designPet, editFigure, NO_LOOK, redrawFromLook, redrawPet, regenerateAll, revisePet } from './activation'
import { openDialog } from './dialog/actions'
import { DEFAULT_FACING, FACINGS, isFacing } from './domain/facing'
import { PLACES, PLACE_KEYS, STROLL_LAYERS, isPlace, isStrollLayer } from './domain/places'
import { choosePlace, setHidden } from './stage/places'
import { changeSettings } from './stage/settings'
import { LIMITS, MAX_CACHED_ANIMATIONS } from './config'
import { fed, petted } from './director/moments'
import { noteMoment } from './director/director'
import { getActivePet, getSettings, setActivePet } from './stage/state'
import { clearAnimations, readCatalog } from './storage/animations'
import { petsRoot } from './storage/files'
import { findPet, listPetSummaries } from './storage/pets'

const HELP = [
  '/pet                           open the settings',
  '/pet pat                       pat your pet',
  '/pet feed                      give it a treat',
  '/pet list                      list all pets',
  '/pet new <name> <look>         draw a new one from a description and switch to it',
  '/pet use <name>                switch pets',
  '/pet name <name>               rename the active pet',
  '/pet personality <text>        describe its personality',
  '/pet look <look>               draw the active pet anew (its animations are cleared)',
  '/pet redraw [change]           adjust its drawing as you say, the rest kept (none: draw it anew)',
  '/pet facing [left|right|front] which way the figure looks (so it walks the right way)',
  '/pet regenerate [name]         draw one or all pets anew from their description',
  '/pet animations                list the cached animations',
  '/pet clear                     clear the cache',
  '/pet chat <0-100>              how often it says something (0 = never)',
  `/pet place [place]             where it shows (${PLACE_KEYS.join(', ')})`,
  '/pet layer [behind|front]      strolls behind or in front of the text',
  '/pet hide | show               hide or show it',
  '/pet status                    show the active pet',
].join('\n')

async function onDialog($: EngineInterface): Promise<string> {
  await openDialog($)

  return 'Settings are open. Esc closes them.'
}

async function onPat($: EngineInterface, pet: ActivePet): Promise<string> {
  await noteMoment($, petted())

  return `You pat ${pet.figure.name}.`
}

async function onFeed($: EngineInterface, pet: ActivePet): Promise<string> {
  await noteMoment($, fed())

  return `${pet.figure.name} gets a treat.`
}

async function onList($: EngineInterface, pet: ActivePet): Promise<string> {
  const pets = await listPetSummaries($)
  const lines = pets.map(({ slug, name }) => `${slug === pet.slug ? '*' : ' '} ${name} (${slug})`)

  return `Pets in ${await petsRoot($)}:\n${lines.join('\n')}`
}

async function onNew($: EngineInterface, rest: string): Promise<string> {
  const [name = '', ...look] = rest.split(/\s+/).filter(Boolean)

  if (!name || look.length === 0) {
    return 'Usage: /pet new <name> <what it looks like>, e.g. /pet new Blub a blue axolotl in a top hat'
  }

  $.clock.after(0, () => void announceDesign($, name, look.join(' ')))

  return `Drawing ${name} … It shows up when it is done.`
}

async function announceDesign($: EngineInterface, name: string, look: string): Promise<void> {
  const result = await designPet($, name, look)
  $.ui.toast(
    'pet' in result
      ? `${result.pet.figure.name} is drawn: ${result.pet.dir}/pet.json`
      : `Could not draw ${name}: ${result.error}.`,
  )
}

async function onUse($: EngineInterface, rest: string): Promise<string> {
  if (!rest) {
    return 'Usage: /pet use <name>. /pet list shows who there is.'
  }

  const loaded = await findPet($, rest)

  if ('error' in loaded) {
    return `Could not find "${rest}": ${loaded.error}`
  }

  await activate($, loaded.pet)

  return `Switched to ${loaded.pet.figure.name}.`
}

async function onName($: EngineInterface, pet: ActivePet, rest: string): Promise<string> {
  if (!rest) {
    return `Its name is ${pet.figure.name}.`
  }

  const changed = await editFigure($, pet, { name: rest })

  return `Your pet is now called ${changed.figure.name}.`
}

async function onPersonality($: EngineInterface, pet: ActivePet, rest: string): Promise<string> {
  if (!rest) {
    return `Personality: ${pet.figure.personality}`
  }

  const changed = await editFigure($, pet, { personality: rest })

  return `${changed.figure.name} is now: ${changed.figure.personality}`
}

async function onLook($: EngineInterface, pet: ActivePet, rest: string): Promise<string> {
  if (!rest) {
    return pet.figure.look
      ? `Look: ${pet.figure.look}\nUse /pet look <description> to draw it anew.`
      : 'Usage: /pet look <description>, e.g. /pet look a penguin with a red scarf'
  }

  $.clock.after(0, () => void announceRedraw($, pet, rest))

  return `Drawing ${pet.figure.name} anew … Its animations are drawn anew as things happen.`
}

async function announceRedraw($: EngineInterface, pet: ActivePet, look?: string): Promise<void> {
  const result = look ? await redrawPet($, pet, look) : await redrawFromLook($, pet)
  $.ui.toast(
    'pet' in result
      ? `${result.pet.figure.name} is drawn anew.`
      : `Could not draw ${pet.figure.name} anew: ${result.error}.`,
  )
}

async function onRedraw($: EngineInterface, pet: ActivePet, change: string): Promise<string> {
  if (!change) {
    if (!pet.figure.look) {
      return `${pet.figure.name} ${NO_LOOK}.`
    }

    $.clock.after(0, () => void announceRedraw($, pet))

    return `Drawing ${pet.figure.name} anew … This takes a moment.`
  }

  $.clock.after(0, () => void announceRevision($, pet, change))

  return `Adjusting ${pet.figure.name}: ${change} … Its animations are drawn anew as things happen.`
}

async function announceRevision($: EngineInterface, pet: ActivePet, change: string): Promise<void> {
  const result = await revisePet($, pet, change)
  $.ui.toast(
    'pet' in result
      ? `${result.pet.figure.name} is adjusted.`
      : `Could not adjust ${pet.figure.name}: ${result.error}.`,
  )
}

async function onFacing($: EngineInterface, pet: ActivePet, rest: string): Promise<string> {
  if (!isFacing(rest)) {
    const current = pet.figure.facing ?? DEFAULT_FACING
    const lines = Object.entries(FACINGS).map(([key, label]) => `${key === current ? '*' : ' '} ${key}: ${label}`)

    return [`${pet.figure.name} faces:`, ...lines].join('\n')
  }

  await editFigure($, pet, { facing: rest })

  return `${pet.figure.name} now faces ${FACINGS[rest]}.`
}

async function onRegenerate($: EngineInterface, rest: string): Promise<string> {
  if (rest) {
    const loaded = await findPet($, rest)

    if ('error' in loaded) {
      return `Could not find "${rest}": ${loaded.error}`
    }

    const { pet } = loaded

    if (!pet.figure.look) {
      return `${pet.figure.name} ${NO_LOOK}.`
    }

    $.clock.after(0, () => void announceRedraw($, pet))

    return `Drawing ${pet.figure.name} anew … This takes a moment.`
  }

  $.clock.after(0, () => void announceRegeneration($))

  return 'Drawing all pets anew, one at a time … This takes a while.'
}

async function announceRegeneration($: EngineInterface): Promise<void> {
  const { redrawn, failed } = await regenerateAll($)
  const done = redrawn.length > 0 ? `Drawn anew: ${redrawn.join(', ')}.` : 'None was drawn anew.'
  $.ui.toast(failed.length > 0 ? `${done} Failed: ${failed.join(', ')}.` : done)
}

async function onAnimations($: EngineInterface, pet: ActivePet): Promise<string> {
  const catalog = await readCatalog($, pet.dir)
  const ranked = [...catalog].sort((one, other) => other.uses - one.uses)
  const lines = ranked.map(entry => `${String(entry.uses).padStart(3)}×  ${entry.id}: ${entry.description}`)

  return catalog.length === 0
    ? `${pet.figure.name} has no animations yet: they are drawn as things happen.`
    : `${catalog.length}/${MAX_CACHED_ANIMATIONS} animations, most used first:\n${lines.join('\n')}`
}

async function onClear($: EngineInterface, pet: ActivePet): Promise<string> {
  const count = await clearAnimations($, pet.dir)

  return `Deleted ${count} animations. New ones are drawn as things happen.`
}

async function onChat($: EngineInterface, rest: string): Promise<string> {
  const value = Number(rest)

  if (!rest || !Number.isFinite(value)) {
    return 'Usage: /pet chat <0-100>'
  }

  const saved = await changeSettings($, old => ({
    ...old,
    chattiness: Math.round(Math.min(100, Math.max(0, value))),
  }))

  return `Chattiness: ${saved.chattiness}%`
}

async function onLayer($: EngineInterface, rest: string): Promise<string> {
  if (!isStrollLayer(rest)) {
    const { strollLayer } = await getSettings($)
    const lines = Object.entries(STROLL_LAYERS).map(([key, label]) => `${key === strollLayer ? '*' : ' '} ${key}: ${label}`)

    return lines.join('\n')
  }

  await changeSettings($, old => ({ ...old, strollLayer: rest }))

  return `Now strolls ${STROLL_LAYERS[rest]}.`
}

async function onPlace($: EngineInterface, rest: string): Promise<string> {
  if (!rest) {
    const { place } = await getSettings($)
    const lines = PLACE_KEYS.map(key => `${key === place ? '*' : ' '} ${key}: ${PLACES[key]}`)

    return lines.join('\n')
  }

  if (!isPlace(rest)) {
    return `Unknown place "${rest}". Places: ${PLACE_KEYS.join(', ')}`
  }

  await choosePlace($, rest)

  return `Now shows ${PLACES[rest]}.`
}

async function onHide($: EngineInterface, pet: ActivePet): Promise<string> {
  await setHidden($, true)

  return `${pet.figure.name} is hidden. Bring it back with /pet show.`
}

async function onShow($: EngineInterface, pet: ActivePet): Promise<string> {
  await setHidden($, false)

  return `${pet.figure.name} is back.`
}

async function onStatus($: EngineInterface, pet: ActivePet): Promise<string> {
  const catalog = await readCatalog($, pet.dir)

  return [
    `${pet.figure.name} (${pet.slug}) in ${pet.dir}`,
    `Personality: ${pet.figure.personality}`,
    `Animations: ${catalog.length}/${MAX_CACHED_ANIMATIONS}`,
  ].join('\n')
}

async function onHelp(): Promise<string> {
  return HELP
}

function dispatch($: EngineInterface, sub: string, pet: ActivePet, rest: string): Promise<string> | undefined {
  switch (sub) {
    case '':
      return onDialog($)
    case 'pat':
      return onPat($, pet)
    case 'feed':
      return onFeed($, pet)
    case 'list':
      return onList($, pet)
    case 'new':
      return onNew($, rest)
    case 'use':
      return onUse($, rest)
    case 'name':
      return onName($, pet, rest)
    case 'personality':
      return onPersonality($, pet, rest)
    case 'look':
      return onLook($, pet, rest)
    case 'facing':
      return onFacing($, pet, rest)
    case 'redraw':
      return onRedraw($, pet, rest)
    case 'regenerate':
      return onRegenerate($, rest)
    case 'animations':
      return onAnimations($, pet)
    case 'clear':
      return onClear($, pet)
    case 'chat':
      return onChat($, rest)
    case 'place':
      return onPlace($, rest)
    case 'layer':
      return onLayer($, rest)
    case 'hide':
      return onHide($, pet)
    case 'show':
      return onShow($, pet)
    case 'status':
      return onStatus($, pet)
    case 'help':
      return onHelp()
    default:
      return undefined
  }
}

const ALIASES: Record<string, string> = {
  rename: 'name',
}

export async function runPetCommand($: EngineInterface, args: string): Promise<string> {
  const [first = '', ...words] = args.trim().split(/\s+/)
  const sub = ALIASES[first.toLowerCase()] ?? first.toLowerCase()
  const pet = await getActivePet($)

  if (!pet) {
    return 'Your pet is not ready yet.'
  }

  const answer = dispatch($, sub, pet, words.join(' ').trim())

  return answer ? await answer : `Unknown subcommand "${first}".\n${HELP}`
}
