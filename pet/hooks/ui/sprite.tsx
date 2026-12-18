import type { ElementTable } from 'claude-code'

import type { Segment } from '../domain/pixels'
import type { PetView } from '../stage/view'

/** The elements the pet's drawings take from a surface's table. */
export type Elements = Pick<ElementTable<'terminal'>, 'Box' | 'Text'>

export function Sprite({ Box, Text }: Elements, view: PetView) {
  return (
    <Box flexDirection="column" width={view.width} flexShrink={0}>
      {view.rows.map(row => (
        <Text wrap="clip">
          {row.map((run: Segment) => (
            <Text color={run.color} backgroundColor={run.backgroundColor}>
              {run.text}
            </Text>
          ))}
        </Text>
      ))}
    </Box>
  )
}

export function Bubble({ Box, Text }: Elements, text: string, width: number) {
  return (
    <Box borderStyle="round" paddingX={1} width={width}>
      <Text>{text}</Text>
    </Box>
  )
}
