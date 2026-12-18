import type { CatalogEntry, Moment, PetFigure } from '../../types'
import { LIMITS, VARIETY_TARGET } from '../config'
import { sizeOf } from '../domain/pixels'

/** The selector's answer: reuse a cached animation, or ask for a new one. */
export type Selection = {
  action: 'reuse' | 'create'
  id: string
  brief: string
  say: string
}

export const SELECTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['action', 'id', 'brief', 'say'],
  properties: {
    action: { type: 'string', enum: ['reuse', 'create'] },
    id: { type: 'string' },
    brief: { type: 'string' },
    say: { type: 'string' },
  },
}

export const ANIMATION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['description', 'tags', 'fps', 'loops', 'extraColors', 'frames'],
  properties: {
    description: { type: 'string' },
    tags: { type: 'array', items: { type: 'string' } },
    fps: { type: 'integer' },
    loops: { type: 'integer' },
    extraColors: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'color'],
        properties: { key: { type: 'string' }, color: { type: 'string' } },
      },
    },
    frames: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
  },
}

function catalogLines(catalog: readonly CatalogEntry[]): string {
  return catalog.length === 0
    ? '(none yet)'
    : catalog.map(entry => `- ${entry.id}: ${entry.description} [${entry.tags.join(', ')}]`).join('\n')
}

export function selectionSystem(figure: PetFigure): string {
  return [
    `You direct the animations of ${figure.name}, a small pixel-art pet beside a coding chat.`,
    `Its personality: ${figure.personality || 'friendly'}.`,
    'Given what is happening now and the animations already drawn, choose one that fits the moment',
    '(action "reuse" with its id), or, when none fits, ask for a new one (action "create" with',
    'a one-sentence brief of what the pet should do, based on what is going on). The request says',
    'how keen to be on new ones. Leave the unused field an empty string.',
    `"say" is an optional remark in character, at most 12 words, in the user's language, never`,
    'advice or code; leave it empty more often than not.',
    'Answer with JSON only: {"action","id","brief","say"}.',
  ].join(' ')
}

/**
 * What the selector sees: the moment, and the animations it may choose,
 * which leave out the one just played so the pet does not repeat itself.
 * While the pet has few animations it is asked to draw new ones more often.
 */
export function selectionPrompt(moment: Moment, choices: readonly CatalogEntry[], cached: number): string {
  const leaning =
    cached < VARIETY_TARGET
      ? `The pet has only ${cached} animations so far: ask for a new one unless one fits this moment well.`
      : 'Reuse one when it fits reasonably.'

  return `Now (${moment.kind}): ${moment.detail}\n\nAnimations to choose from:\n${catalogLines(choices)}\n\n${leaning}`
}

export function generationSystem(figure: PetFigure): string {
  const { width, height } = sizeOf(figure)
  const legend = Object.entries(figure.palette)
    .map(([key, color]) => `${key}=${color}`)
    .join(' ')

  return [
    `You are a pixel artist animating an existing ${width}x${height} character. Keep it recognizable:`,
    'its outline, colors and proportions stay; change its pose, expression, eyes, limbs and',
    'position within the frame, and add small props or effects (sparks, hearts, sweat, z, notes)',
    'where they help. Every frame is exactly',
    `${height} strings of exactly ${width} characters; "." is transparent and every other character`,
    `is a palette key: the figure's (${legend}) or up to ${LIMITS.extraColors} extra colors you`,
    'define as {"key","color"} with one new character and #rrggbb.',
    `Draw 2 to 6 frames that loop smoothly; fps from 1 to ${LIMITS.fps}; loops from 1 to ${LIMITS.loops}.`,
    'Make the motion plain to see: from one frame to the next change a good part of the figure (a',
    'tenth of it or more), by moving it, its limbs or its head, so it never reads as a still picture.',
    'Give a short description of what the animation shows and a few lowercase tags for when it',
    'fits. Answer with JSON only: {"description","tags","fps","loops","extraColors","frames"}.',
  ].join(' ')
}

export function generationPrompt(figure: PetFigure, brief: string, moment: Moment): string {
  return [
    ...(figure.look ? [`The character is ${figure.look}.`] : []),
    ...(figure.facing && figure.facing !== 'front'
      ? [`It faces ${figure.facing}: keep it facing ${figure.facing} in every frame.`]
      : []),
    'The character, frame 0:',
    ...figure.pixels,
    '',
    `Animate: ${brief}`,
    `Context (${moment.kind}): ${moment.detail}`,
  ].join('\n')
}

/** Sent with a second try when a drawing barely moved. */
export function tooStill(motion: number): string {
  return `\n\nYour last drawing barely moved: only ${Math.round(motion * 100)}% of the figure changed between frames. Draw it again with clearly bigger motion.`
}

/** The JSON object in a model's reply, whether or not the schema held it to JSON alone. */
export function parseReply(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')

  if (start < 0 || end <= start) {
    return undefined
  }

  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return undefined
  }
}

export function toSelection(raw: unknown): Selection | undefined {
  const answer = raw as Partial<Selection> | undefined

  if (answer?.action !== 'reuse' && answer?.action !== 'create') {
    return undefined
  }

  return {
    action: answer.action,
    id: typeof answer.id === 'string' ? answer.id : '',
    brief: typeof answer.brief === 'string' ? answer.brief : '',
    say: typeof answer.say === 'string' ? answer.say.trim() : '',
  }
}
