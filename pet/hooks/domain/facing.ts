import type { Facing } from '../../types'

/**
 * Which way a figure looks decides how it walks: a figure is drawn mirrored
 * only when it walks against the way it looks, and one facing the viewer
 * never is. A figure that says nothing looks right, as figures before 0.4 did.
 */

export const FACINGS: Record<Facing, string> = {
  right: 'mot høyre',
  left: 'mot venstre',
  front: 'mot deg (forfra)',
}

export const DEFAULT_FACING: Facing = 'right'

export function isFacing(value: unknown): value is Facing {
  return typeof value === 'string' && value in FACINGS
}

/**
 * Only a figure seen from the side has a walk cycle: one facing the viewer
 * trotting across the screen looks wrong, so it glides instead.
 */
export function canWalk(facing: Facing | undefined): boolean {
  return (facing ?? DEFAULT_FACING) !== 'front'
}

export function isMirroredWalking(facing: Facing | undefined, isWalkingLeft: boolean): boolean {
  switch (facing ?? DEFAULT_FACING) {
    case 'front':
      return false
    case 'left':
      return !isWalkingLeft
    case 'right':
      return isWalkingLeft
  }
}
