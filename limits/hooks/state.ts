import { atom, read, update } from 'claude-code'
import type { EngineInterface, SessionRateLimit } from 'claude-code'

import type { LimitWindow } from '../types'
import { LABELS, STORE_KEY } from './config'

/**
 * The bars' state, owned here: what the status line reads, and the one place that
 * writes it. Writing redraws the status line.
 */

const windows = atom({ plugin: 'limits', key: 'windows' } as const, [] as LimitWindow[])
const now = atom({ plugin: 'limits', key: 'now' } as const, 0)
const isHidden = atom({ plugin: 'limits', key: 'isHidden' } as const, false)

const ORDER = Object.keys(LABELS)

function rank(kind: string): number {
  const index = ORDER.indexOf(kind)

  return index < 0 ? ORDER.length : index
}

/** Keeps the windows the bars know how to name, in its order. */
export async function setWindows($: EngineInterface, limits: readonly SessionRateLimit[]): Promise<void> {
  const known = limits
    .filter(limit => limit.kind in LABELS)
    .map(({ kind, percentUsed, resetsAt }) => ({ kind, percentUsed, ...(resetsAt ? { resetsAt } : {}) }))
    .sort((left, right) => rank(left.kind) - rank(right.kind))

  await update($, windows, () => known)
}

export async function getWindows($: EngineInterface): Promise<LimitWindow[]> {
  return read($, windows)
}

export async function tick($: EngineInterface): Promise<void> {
  const time = await $.clock.now()
  await update($, now, () => time)
}

export async function getNow($: EngineInterface): Promise<number> {
  return read($, now)
}

export async function loadHidden($: EngineInterface): Promise<void> {
  const stored = (await $.store.get(STORE_KEY)) === true
  await update($, isHidden, () => stored)
}

export async function getHidden($: EngineInterface): Promise<boolean> {
  return read($, isHidden)
}

export async function setHidden($: EngineInterface, value: boolean): Promise<void> {
  await update($, isHidden, () => value)
  await $.store.set(STORE_KEY, value)
}
