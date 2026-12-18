import type { CatalogEntry, Moment, PetFigure } from '../../types'
import { LIMITS } from '../config'
import { sizeOf } from '../domain/pixels'

/** The remark's answer: what the pet says, or nothing. */
export const REMARK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['say'],
  properties: { say: { type: 'string' } },
}

export const ANIMATION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['description', 'fps', 'loops', 'extraColors', 'frames'],
  properties: {
    description: { type: 'string' },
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

export function remarkSystem(figure: PetFigure): string {
  return [
    `You speak for ${figure.name}, a small pixel-art pet beside a coding chat.`,
    `Its personality: ${figure.personality || 'friendly'}.`,
    'Say one short remark in character about what is going on, at most 12 words, in the language',
    "the user writes in; never advice, code or instructions. Answer with JSON only: {\"say\"}.",
  ].join(' ')
}

export function remarkPrompt(moment: Moment): string {
  return `Now (${moment.kind}): ${moment.detail}`
}

export function generationSystem(figure: PetFigure): string {
  const { width, height } = sizeOf(figure)
  const legend = Object.entries(figure.palette)
    .map(([key, color]) => `${key}=${color}`)
    .join(' ')

  return [
    `You are a pixel artist animating ${figure.name}, an existing ${width}x${height} character that keeps`,
    `a user company beside a coding chat. Its personality: ${figure.personality || 'friendly'}.`,
    'Keep it recognizable: its outline, colors and proportions stay; change its pose, expression,',
    'eyes, limbs and position within the frame.',
    'Given what is going on, think of something this character would sensibly do right now, in',
    'character: a reaction, a little act or a bit of fun that a viewer gets at a glance. It should',
    'make sense for the situation and for this animal; nothing random or far-fetched. It will be',
    'played again in similar moments, so keep it general: show what the pet does, not the content',
    'of the work. It must read in a tiny sprite: one clear action; small simple props or effects',
    '(a heart, sparks, a sweat drop, z, notes, ! or ?, a tiny tool) only where they read clearly;',
    'never text, screens, code, documents or scenery.',
    'Every frame is exactly',
    `${height} strings of exactly ${width} characters; "." is transparent and every other character`,
    `is a palette key: the figure's (${legend}) or up to ${LIMITS.extraColors} extra colors you`,
    'define as {"key","color"} with one new character and #rrggbb.',
    `Draw 2 to 6 frames that loop smoothly; fps from 1 to ${LIMITS.fps}; loops from 1 to ${LIMITS.loops}.`,
    'Make the motion plain to see: from one frame to the next change a good part of the figure (a',
    'tenth of it or more), by moving it, its limbs or its head, so it never reads as a still picture.',
    'Give a short plain description of what the pet does (like "hops and wags its tail").',
    'Answer with JSON only: {"description","fps","loops","extraColors","frames"}.',
  ].join(' ')
}

/**
 * What the generator draws from: the figure, what is going on, and what the
 * pet already does in moments like it, so the new one is something else.
 */
export function generationPrompt(figure: PetFigure, moment: Moment, existing: readonly CatalogEntry[]): string {
  const others = existing.map(entry => `- ${entry.description}`)

  return [
    ...(figure.look ? [`The character is ${figure.look}.`] : []),
    ...(figure.facing && figure.facing !== 'front'
      ? [`It faces ${figure.facing}: keep it facing ${figure.facing} in every frame.`]
      : []),
    'The character, frame 0:',
    ...figure.pixels,
    '',
    `What is going on (${moment.kind}): ${moment.detail}`,
    ...(others.length > 0 ? ['It already does these in such moments; do something clearly different:', ...others] : []),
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
