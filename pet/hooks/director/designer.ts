import type { EngineInterface } from 'claude-code'

import type { PetFigure } from '../../types'
import { DEFAULT_PERSONALITY, DESIGN_TIMEOUT_MS, GENERATE_MODEL, LIMITS } from '../config'
import { canWalk, isFacing } from '../domain/facing'
import { cleanPalette, normalizeGrid, TRANSPARENT, walkCycle } from '../domain/pixels'
import { petsRoot } from '../storage/files'
import { parseReply } from './prompts'

/**
 * The designer draws a new pet's base figure from what the person says it
 * looks like, the figure every animation of it is later drawn from; or
 * revises a figure it has, changing only what the person asks.
 */

const SIZE = { width: 16, height: 12 }

/** Less than this share of the grid colored is no figure, only a speck. */
const MIN_FILLED = 0.15

const FIGURE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['personality', 'facing', 'palette', 'pixels', 'walk'],
  properties: {
    personality: { type: 'string' },
    palette: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'color'],
        properties: { key: { type: 'string' }, color: { type: 'string' } },
      },
    },
    pixels: { type: 'array', items: { type: 'string' } },
    facing: { type: 'string', enum: ['left', 'right', 'front'] },
    walk: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
  },
}

const SYSTEM = [
  'You are a pixel artist. Design a small, charming, instantly recognizable character to live',
  `beside a coding chat in a terminal, as pixel art of exactly ${SIZE.width} columns by ${SIZE.height} rows:`,
  `${SIZE.height} strings of ${SIZE.width} characters, "." transparent, every other character a palette key.`,
  'Use 3 to 8 colors, each {"key","color"} with a one-letter key and #rrggbb. Give it a clear',
  'silhouette that fills most of the grid, eyes that stand out, and transparent space around it.',
  'It is drawn in half blocks on a dark terminal: do not rely on a dark outline alone.',
  'Keep its anatomy believable for the view: an animal facing the viewer is drawn sitting or',
  'standing as seen from the front, a four-legged one showing only its two front paws at the',
  'bottom, never four legs in a row. Four legs belong to a side view.',
  'Do not settle for the stock picture: make it a character of its own, and follow the',
  'description wherever it is specific.',
  'Say which way it looks in "facing": "left", "right", or "front" when it faces the viewer.',
  '"walk" is optional and empty by default. Only for a figure drawn from the side ("left" or',
  '"right") whose legs or wings would visibly move as it goes, you may draw a walk cycle of 2 to 4',
  'frames of the same size and colors, body and head staying where frame 0 has them. Never draw',
  'one for a figure facing the viewer, nor for one that glides, floats or rolls: leave it empty.',
  'Also write its personality in at most 15 words, in the language of the description.',
  'Answer with JSON only: {"personality","facing","palette","pixels","walk"}.',
].join(' ')

const REVISE_SYSTEM = [
  'You are a pixel artist revising an existing character that lives beside a coding chat in a',
  `terminal, as pixel art of exactly ${SIZE.width} columns by ${SIZE.height} rows: ${SIZE.height} strings`,
  `of ${SIZE.width} characters, "." transparent, every other character a palette key.`,
  'Apply the change asked for and keep everything else as it is: the same view, pose, silhouette,',
  'proportions, colors and details, unless the change asks otherwise. Change as few pixels as the',
  'change needs, and make it read clearly at this size.',
  'Return the whole palette, 3 to 8 colors, each {"key","color"} with a one-letter key and #rrggbb:',
  'keep the keys and colors it has, and add or change only those the change needs.',
  'Say which way it looks in "facing": "left", "right", or "front", as it is unless the change',
  'turns it. If it has a walk cycle, apply the change to every frame of it too; give none for a',
  'figure facing the viewer. Return the personality as it is.',
  'Answer with JSON only: {"personality","facing","palette","pixels","walk"}.',
].join(' ')

/** A drawn figure, or in words why none came. */
export type Design = { figure: PetFigure } | { error: string }

const MAX_TOKENS = 8_000
const ATTEMPTS = 2

function toDesign(raw: unknown, name: string, look: string): Design {
  const answer = (raw ?? {}) as { personality?: unknown; facing?: unknown; palette?: unknown; pixels?: unknown; walk?: unknown }
  const pairs = Array.isArray(answer.palette)
    ? answer.palette.map(item => [(item as { key?: unknown })?.key, (item as { color?: unknown })?.color])
    : []
  const palette = cleanPalette(Object.fromEntries(pairs.filter(([key]) => typeof key === 'string')))
  const pixels = normalizeGrid(answer.pixels, SIZE, palette)
  const filled = pixels.join('').split('').filter(key => key !== TRANSPARENT).length
  const cells = SIZE.width * SIZE.height

  if (Object.keys(palette).length === 0) {
    return { error: 'the reply had no valid colors' }
  }

  if (filled < cells * MIN_FILLED) {
    return { error: `the drawing was nearly empty (${filled} of ${cells} pixels)` }
  }

  const personality = typeof answer.personality === 'string' ? answer.personality.trim() : ''
  const facing = isFacing(answer.facing) ? answer.facing : 'front'
  const walk = canWalk(facing) ? walkCycle(answer.walk, SIZE, palette) : undefined

  return {
    figure: {
      name: name.trim().slice(0, LIMITS.name),
      personality: (personality || DEFAULT_PERSONALITY).slice(0, LIMITS.personality),
      ...(look.trim() ? { look: look.trim().slice(0, LIMITS.look) } : {}),
      facing,
      palette,
      pixels,
      ...(walk ? { walk } : {}),
    },
  }
}
/**
 * A nudge drawn at random for each drawing, so that the same few words do not
 * come back as the same stock picture: the model takes it for what the
 * description leaves open, and only for that.
 */
const IDEAS = {
  pose: ['sitting', 'standing', 'mid-stride', 'lying down', 'curled up', 'stretching', 'peeking out', 'mid-jump'],
  view: ['from the side, facing left', 'from the side, facing right', 'from the front'],
  palette: ['warm', 'cool', 'pastel', 'earthy', 'bold and saturated', 'muted', 'unexpected but fitting'],
} as const

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T
}

function inspiration(): string {
  const idea = `${pick(IDEAS.pose)}, seen ${pick(IDEAS.view)}, with a ${pick(IDEAS.palette)} palette`

  return `Where the description leaves pose, view or colors open, try this rather than the obvious: ${idea}.`
}

/** What the designer is asked: the name, the look, a personality the pet already has, and a nudge. */
function designPrompt(name: string, look: string, personality?: string): string {
  return [
    `Name: ${name}`,
    `What it looks like: ${look}`,
    ...(personality ? [`Personality: ${personality}`] : []),
    '',
    inspiration(),
  ].join('\n')
}

/** A reply the designer could not use, kept beside the pets to see what went wrong. */
async function keepRejected($: EngineInterface, text: string, error: string): Promise<void> {
  await $.fs.write(`${await petsRoot($)}/.designer-rejected.txt`, `${error}\n\n${text}\n`)
}

/** What the reviser is asked: the figure as it is, every pixel and color of it, and the change. */
function revisePrompt(figure: PetFigure, change: string): string {
  const palette = Object.entries(figure.palette).map(([key, color]) => `${key}=${color}`)
  const walk = (figure.walk ?? []).flatMap((frame, index) => [`Walk frame ${index + 1}:`, ...frame])

  return [
    `Name: ${figure.name}`,
    ...(figure.look ? [`What it looks like: ${figure.look}`] : []),
    `Personality: ${figure.personality}`,
    `Facing: ${figure.facing ?? 'right'}`,
    `Palette: ${palette.join(' ')}`,
    'The figure now:',
    ...figure.pixels,
    ...walk,
    '',
    `Change: ${change}`,
  ].join('\n')
}

type Request = { system: string; prompt: string; name: string; look: string }

async function askDesigner($: EngineInterface, { system, prompt, name, look }: Request): Promise<Design> {
  const reply = await $.model.complete({
    model: GENERATE_MODEL,
    system,
    prompt,
    schema: FIGURE_SCHEMA,
    maxTokens: MAX_TOKENS,
    timeoutMs: DESIGN_TIMEOUT_MS,
  })

  if (!reply.isAnswered) {
    return { error: `the model did not answer (${reply.reason === 'api-error' ? reply.error : reply.reason})` }
  }

  const parsed = parseReply(reply.text)
  const design: Design =
    parsed === undefined
      ? {
          error:
            reply.usage.output_tokens >= MAX_TOKENS ? 'the reply was too long and got cut off' : 'the reply was not JSON',
        }
      : toDesign(parsed, name, look)

  if ('error' in design) {
    await keepRejected($, reply.text, design.error)
  }

  return design
}

/**
 * A base figure for `name` looking as `look` says, or why none could be drawn;
 * a drawing that fails is asked for once more. Only the words count: a pet
 * drawn again is drawn from its description, never from its old drawing.
 */
export async function designFigure(
  $: EngineInterface,
  name: string,
  look: string,
  personality?: string,
): Promise<Design> {
  let design: Design = { error: 'not tried' }

  for (let attempt = 0; attempt < ATTEMPTS && 'error' in design; attempt += 1) {
    design = await askDesigner($, { system: SYSTEM, prompt: designPrompt(name, look, personality), name, look })
  }

  return design
}

/**
 * The figure with `change` applied and the rest kept, from its own drawing;
 * its description gains the change, so a later full redraw keeps it too.
 */
export async function reviseFigure($: EngineInterface, figure: PetFigure, change: string): Promise<Design> {
  const look = [figure.look, change.trim()].filter(Boolean).join('; ')
  const request = { system: REVISE_SYSTEM, prompt: revisePrompt(figure, change.trim()), name: figure.name, look }
  let design: Design = { error: 'not tried' }

  for (let attempt = 0; attempt < ATTEMPTS && 'error' in design; attempt += 1) {
    design = await askDesigner($, request)
  }

  return design
}
