import type { RenderElement } from 'claude-code'

import type { PetView } from '../stage/view'
import { Bubble, Sprite } from './sprite'
import type { Elements } from './sprite'

const BUBBLE_MAX_WIDTH = 30
const BUBBLE_MIN_WIDTH = 12

/**
 * Beside the prompt: the pet's name in the cell, and the pet with its speech
 * floating above it, clear of the prompt.
 */
export function besidePrompt(
  elements: Elements,
  view: PetView,
  room: { maxColumns: number; floatColumns: number },
) {
  const { Box, Text } = elements
  const hasCell = room.maxColumns >= view.width
  const bubbleWidth = Math.min(BUBBLE_MAX_WIDTH, room.floatColumns - view.width - 1)

  return (
    <Box width={hasCell ? view.width : 0}>
      {hasCell && <Text dimColor>{view.name.slice(0, view.width)}</Text>}
      <Box position="absolute" anchor="above" right={0} flexDirection="row" alignItems="flex-end" gap={1}>
        {view.speech && bubbleWidth >= BUBBLE_MIN_WIDTH && Bubble(elements, view.speech, bubbleWidth)}
        {Sprite(elements, view)}
      </Box>
    </Box>
  )
}

/** The band above the prompt: the pet, its name and what it says. */
export function band(elements: Elements, view: PetView) {
  const { Box, Text } = elements

  return (
    <Box flexDirection="row" alignItems="flex-end" gap={1}>
      {Sprite(elements, view)}
      <Text>
        <Text dimColor>{view.name}</Text>
        {view.speech ? `: ${view.speech}` : ''}
      </Text>
    </Box>
  )
}

/** The pet's own pane: the pet, and what it says under it. */
export function pane(elements: Elements, view: PetView, columns: number) {
  const { Box, Text } = elements

  return (
    <Box flexDirection="column" alignItems="center" gap={1} width={columns}>
      {Sprite(elements, view)}
      <Text dimColor>{view.name}</Text>
      {view.speech && Bubble(elements, view.speech, Math.min(columns, BUBBLE_MAX_WIDTH))}
    </Box>
  )
}

/** A row of the transcript or the spinner with the pet in front of it. */
export function inFront(elements: Elements, view: PetView, row: RenderElement) {
  const { Box } = elements

  return (
    <Box flexDirection="row" gap={1}>
      {Sprite(elements, view)}
      <Box flexDirection="column" flexGrow={1}>
        {row}
      </Box>
    </Box>
  )
}

/** The window's blank background, the pet standing in it at `left`, `top`. */
export function underlay(elements: Elements, view: PetView, at: { left: number; top: number }) {
  const { Box } = elements

  return (
    <Box position="absolute" left={at.left} top={at.top}>
      {Sprite(elements, view)}
    </Box>
  )
}

/** The strolling pet in front of the text: a float from an empty cell beside the prompt. */
export function strollerInFront(elements: Elements, view: PetView, at: { right: number; bottom: number }) {
  const { Box } = elements

  return (
    <Box width={0}>
      <Box position="absolute" anchor="above" right={at.right} bottom={at.bottom}>
        {Sprite(elements, view)}
      </Box>
    </Box>
  )
}
