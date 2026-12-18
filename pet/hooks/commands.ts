import type { EngineInterface } from 'claude-code'

import type { ActivePet, PetFigure } from '../types'
import { activate, designPet, editFigure, NO_LOOK, redrawFromLook, redrawPet, regenerateAll } from './activation'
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
  '/pet                         åpne innstillingene',
  '/pet pat                     klapp kjæledyret',
  '/pet feed                    gi det mat',
  '/pet list                    vis alle kjæledyr',
  '/pet new <navn> <utseende>   tegn et nytt etter beskrivelsen og bytt til det',
  '/pet use <navn>              bytt kjæledyr',
  '/pet name <navn>             gi det aktive et nytt navn',
  '/pet personality <tekst>     beskriv personligheten',
  '/pet look <utseende>         tegn det aktive på nytt (animasjonene tømmes)',
  '/pet facing [left|right|front] hvilken vei figuren ser (for å gå riktig vei)',
  '/pet regenerate [navn]       tegn ett eller alle på nytt fra beskrivelsen',
  '/pet animations              vis animasjonene i cachen',
  '/pet clear                   tøm cachen',
  '/pet chat <0-100>            hvor ofte det sier noe (0 = aldri)',
  `/pet place [sted]            hvor det vises (${PLACE_KEYS.join(', ')})`,
  '/pet layer [behind|front]    går bak eller foran teksten i bakgrunnen',
  '/pet hide | show             skjul eller vis det',
  '/pet status                  vis det aktive kjæledyret',
].join('\n')

async function onDialog($: EngineInterface): Promise<string> {
  await openDialog($)

  return 'Innstillingene er åpne. Esc lukker.'
}

async function onPat($: EngineInterface, pet: ActivePet): Promise<string> {
  await noteMoment($, petted())

  return `Du klapper ${pet.figure.name}.`
}

async function onFeed($: EngineInterface, pet: ActivePet): Promise<string> {
  await noteMoment($, fed())

  return `${pet.figure.name} får en godbit.`
}

async function onList($: EngineInterface, pet: ActivePet): Promise<string> {
  const pets = await listPetSummaries($)
  const lines = pets.map(({ slug, name }) => `${slug === pet.slug ? '*' : ' '} ${name} (${slug})`)

  return `Kjæledyr i ${await petsRoot($)}:\n${lines.join('\n')}`
}

async function onNew($: EngineInterface, rest: string): Promise<string> {
  const [name = '', ...look] = rest.split(/\s+/).filter(Boolean)

  if (!name || look.length === 0) {
    return 'Bruk: /pet new <navn> <hvordan det ser ut>, f.eks. /pet new Blub en blå axolotl med flosshatt'
  }

  $.clock.after(0, () => void announceDesign($, name, look.join(' ')))

  return `Tegner ${name} … Det dukker opp når det er ferdig.`
}

async function announceDesign($: EngineInterface, name: string, look: string): Promise<void> {
  const result = await designPet($, name, look)
  $.ui.toast(
    'pet' in result
      ? `${result.pet.figure.name} er tegnet: ${result.pet.dir}/pet.json`
      : `Klarte ikke å tegne ${name}: ${result.error}.`,
  )
}

async function onUse($: EngineInterface, rest: string): Promise<string> {
  if (!rest) {
    return 'Bruk: /pet use <navn>. /pet list viser hvem som finnes.'
  }

  const loaded = await findPet($, rest)

  if ('error' in loaded) {
    return `Fant ikke «${rest}»: ${loaded.error}`
  }

  await activate($, loaded.pet)

  return `Byttet til ${loaded.pet.figure.name}.`
}

async function onName($: EngineInterface, pet: ActivePet, rest: string): Promise<string> {
  if (!rest) {
    return `Navnet er ${pet.figure.name}.`
  }

  const changed = await editFigure($, pet, { name: rest })

  return `Kjæledyret heter nå ${changed.figure.name}.`
}

async function onPersonality($: EngineInterface, pet: ActivePet, rest: string): Promise<string> {
  if (!rest) {
    return `Personlighet: ${pet.figure.personality}`
  }

  const changed = await editFigure($, pet, { personality: rest })

  return `${changed.figure.name} er nå: ${changed.figure.personality}`
}

async function onLook($: EngineInterface, pet: ActivePet, rest: string): Promise<string> {
  if (!rest) {
    return pet.figure.look
      ? `Utseende: ${pet.figure.look}\nBruk /pet look <beskrivelse> for å tegne det på nytt.`
      : 'Bruk: /pet look <beskrivelse>, f.eks. /pet look en pingvin med rødt skjerf'
  }

  $.clock.after(0, () => void announceRedraw($, pet, rest))

  return `Tegner ${pet.figure.name} på nytt … Animasjonene tegnes også på nytt etter hvert.`
}

async function announceRedraw($: EngineInterface, pet: ActivePet, look?: string): Promise<void> {
  const result = look ? await redrawPet($, pet, look) : await redrawFromLook($, pet)
  $.ui.toast(
    'pet' in result
      ? `${result.pet.figure.name} er tegnet på nytt.`
      : `Klarte ikke å tegne ${pet.figure.name} på nytt: ${result.error}.`,
  )
}

async function onFacing($: EngineInterface, pet: ActivePet, rest: string): Promise<string> {
  if (!isFacing(rest)) {
    const current = pet.figure.facing ?? DEFAULT_FACING
    const lines = Object.entries(FACINGS).map(([key, label]) => `${key === current ? '*' : ' '} ${key}: ${label}`)

    return [`${pet.figure.name} ser:`, ...lines].join('\n')
  }

  await editFigure($, pet, { facing: rest })

  return `${pet.figure.name} ser nå ${FACINGS[rest]}.`
}

async function onRegenerate($: EngineInterface, rest: string): Promise<string> {
  if (rest) {
    const loaded = await findPet($, rest)

    if ('error' in loaded) {
      return `Fant ikke «${rest}»: ${loaded.error}`
    }

    const { pet } = loaded

    if (!pet.figure.look) {
      return `${pet.figure.name} ${NO_LOOK}.`
    }

    $.clock.after(0, () => void announceRedraw($, pet))

    return `Tegner ${pet.figure.name} på nytt … Det tar litt tid.`
  }

  $.clock.after(0, () => void announceRegeneration($))

  return 'Tegner alle kjæledyrene på nytt, ett om gangen … Det tar litt tid.'
}

async function announceRegeneration($: EngineInterface): Promise<void> {
  const { redrawn, failed } = await regenerateAll($)
  const done = redrawn.length > 0 ? `Tegnet på nytt: ${redrawn.join(', ')}.` : 'Ingen ble tegnet på nytt.'
  $.ui.toast(failed.length > 0 ? `${done} Klarte ikke: ${failed.join(', ')}.` : done)
}

async function onAnimations($: EngineInterface, pet: ActivePet): Promise<string> {
  const catalog = await readCatalog($, pet.dir)
  const ranked = [...catalog].sort((one, other) => other.uses - one.uses)
  const lines = ranked.map(entry => `${String(entry.uses).padStart(3)}×  ${entry.id}: ${entry.description}`)

  return catalog.length === 0
    ? `${pet.figure.name} har ingen animasjoner ennå: de tegnes etter hvert som noe skjer.`
    : `${catalog.length}/${MAX_CACHED_ANIMATIONS} animasjoner, mest brukt først:\n${lines.join('\n')}`
}

async function onClear($: EngineInterface, pet: ActivePet): Promise<string> {
  const count = await clearAnimations($, pet.dir)

  return `Slettet ${count} animasjoner. Nye tegnes fra grunnfiguren.`
}

async function onChat($: EngineInterface, rest: string): Promise<string> {
  const value = Number(rest)

  if (!rest || !Number.isFinite(value)) {
    return 'Bruk: /pet chat <0-100>'
  }

  const saved = await changeSettings($, old => ({
    ...old,
    chattiness: Math.round(Math.min(100, Math.max(0, value))),
  }))

  return `Pratsomhet: ${saved.chattiness}%`
}

async function onLayer($: EngineInterface, rest: string): Promise<string> {
  if (!isStrollLayer(rest)) {
    const { strollLayer } = await getSettings($)
    const lines = Object.entries(STROLL_LAYERS).map(([key, label]) => `${key === strollLayer ? '*' : ' '} ${key}: ${label}`)

    return lines.join('\n')
  }

  await changeSettings($, old => ({ ...old, strollLayer: rest }))

  return `Går nå ${STROLL_LAYERS[rest]}.`
}

async function onPlace($: EngineInterface, rest: string): Promise<string> {
  if (!rest) {
    const { place } = await getSettings($)
    const lines = PLACE_KEYS.map(key => `${key === place ? '*' : ' '} ${key}: ${PLACES[key]}`)

    return lines.join('\n')
  }

  if (!isPlace(rest)) {
    return `Ukjent sted «${rest}». Steder: ${PLACE_KEYS.join(', ')}`
  }

  await choosePlace($, rest)

  return `Vises nå ${PLACES[rest]}.`
}

async function onHide($: EngineInterface, pet: ActivePet): Promise<string> {
  await setHidden($, true)

  return `${pet.figure.name} er skjult. Vis igjen med /pet show.`
}

async function onShow($: EngineInterface, pet: ActivePet): Promise<string> {
  await setHidden($, false)

  return `${pet.figure.name} er tilbake.`
}

async function onStatus($: EngineInterface, pet: ActivePet): Promise<string> {
  const catalog = await readCatalog($, pet.dir)

  return [
    `${pet.figure.name} (${pet.slug}) i ${pet.dir}`,
    `Personlighet: ${pet.figure.personality}`,
    `Animasjoner: ${catalog.length}/${MAX_CACHED_ANIMATIONS}`,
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
  klapp: 'pat',
  sted: 'place',
  lag: 'layer',
  mat: 'feed',
  ny: 'new',
  bruk: 'use',
  navn: 'name',
  personlighet: 'personality',
  utseende: 'look',
  retning: 'facing',
  regenerer: 'regenerate',
  animasjoner: 'animations',
  tøm: 'clear',
  prat: 'chat',
  skjul: 'hide',
  vis: 'show',
  hjelp: 'help',
}

export async function runPetCommand($: EngineInterface, args: string): Promise<string> {
  const [first = '', ...words] = args.trim().split(/\s+/)
  const sub = ALIASES[first.toLowerCase()] ?? first.toLowerCase()
  const pet = await getActivePet($)

  if (!pet) {
    return 'Kjæledyret er ikke klart ennå.'
  }

  const answer = dispatch($, sub, pet, words.join(' ').trim())

  return answer ? await answer : `Ukjent underkommando «${first}».\n${HELP}`
}
