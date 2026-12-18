import type { MomentKind } from '../../types'

/** Every kind of moment the pet answers; a cached animation belongs to one. */
const KINDS: ReadonlySet<string> = new Set<MomentKind>([
  'greeting',
  'listening',
  'working',
  'trouble',
  'done',
  'petted',
  'fed',
  'sleeping',
])

export const isMomentKind = (value: unknown): value is MomentKind => typeof value === 'string' && KINDS.has(value)
