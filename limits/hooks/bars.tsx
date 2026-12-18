import type { ElementTable } from 'claude-code'

import type { LimitWindow } from '../types'
import { colorAt, segments } from './segments'
import { BAR, LABEL_COLOR, LABELS, MUTED_COLOR } from './config'
import { timeLeft } from './time'

type Elements = Pick<ElementTable<'terminal'>, 'Box' | 'Text'>

/** Cells a window takes besides its segments: the label, the percent and the countdown. */
const LABEL = 3
const PERCENT = 5
const COUNTDOWN = 11
const FIXED = LABEL + PERCENT + COUNTDOWN
const GAP = 3

/**
 * One bar's length: the windows side by side on one row where they fit, else
 * one a row where the rows are there, else side by side as short as they go.
 */
export function layout(count: number, columns: number, rows: number): { barWidth: number; isStacked: boolean } {
  const sideBySide = Math.floor((columns - GAP * (count - 1)) / count) - FIXED

  if (count <= 1 || sideBySide >= BAR.min || rows < count) {
    return { barWidth: Math.max(BAR.min, Math.min(BAR.max, count <= 1 ? columns - FIXED : sideBySide)), isStacked: false }
  }

  return { barWidth: Math.max(BAR.min, Math.min(BAR.max, columns - FIXED)), isStacked: true }
}

function windowRow({ Box, Text }: Elements, window: LimitWindow, barWidth: number, now: number) {
  const label = LABELS[window.kind] ?? window.kind
  const percent = Math.round(window.percentUsed)
  const left = timeLeft(window.resetsAt, now)

  return (
    <Box key={window.kind} flexDirection="row">
      <Text color={LABEL_COLOR} weight="bold">
        {label.padEnd(LABEL)}
      </Text>
      {segments(window.percentUsed, barWidth).map(segment => (
        <Text color={segment.color}>{segment.glyph}</Text>
      ))}
      <Text color={colorAt(percent / 100)} weight="bold">
        {`${percent}%`.padStart(PERCENT)}
      </Text>
      <Text color={MUTED_COLOR}>{(left ? `  ↻ ${left}` : '').padEnd(COUNTDOWN)}</Text>
    </Box>
  )
}

export function limitsBars(elements: Elements, windows: LimitWindow[], space: { columns: number; rows: number }, now: number) {
  const { Box, Text } = elements
  const { barWidth, isStacked } = layout(windows.length, space.columns, space.rows)
  const rows = windows.map(window => windowRow(elements, window, barWidth, now))

  if (isStacked) {
    return <Box flexDirection="column">{rows}</Box>
  }

  return (
    <Box flexDirection="row">
      {rows.flatMap((row, index) => (index === 0 ? [row] : [<Text color={MUTED_COLOR}>{' ┊ '}</Text>, row]))}
    </Box>
  )
}
