import type { EngineInterface } from 'claude-code'

import type { ActivePet, Grid, Palette, Place, StrollLayer } from '../../types'
import { canWalk, isMirroredWalking } from '../domain/facing'
import { isShownAt } from '../domain/places'
import { downscale, mirror, rasterize, staged } from '../domain/pixels'
import type { Segment } from '../domain/pixels'
import { getActivePet, getFrame, getPlayback, getSettings, getSpeech, getStep } from './state'

/**
 * Everything a drawing of the pet needs. Reading it subscribes the drawing to
 * what it read, so each shape reads only what it shows: an avatar in the
 * transcript reads no frame, and is not drawn again on every beat.
 */
export type PetView = { name: string; width: number; rows: Segment[][]; speech?: string }

/**
 * `full`: the animated pet. `walk`: the same strolling, its walk cycle where
 * it has one and nothing else plays. `mini`: the animated pet at half size.
 * `still`: the base figure, unmoving. `avatar`: the base figure at half size.
 */
export type Shape = 'full' | 'walk' | 'mini' | 'still' | 'avatar'

type Picture = { grid: Grid; palette: Palette }

async function animated($: EngineInterface, pet: ActivePet): Promise<Picture & { isUp: boolean }> {
  const current = await getPlayback($)
  const index = await getFrame($)
  const { figure } = pet

  if (!current) {
    return { grid: figure.pixels, palette: figure.palette, isUp: index === 1 }
  }

  const { frames, palette } = current.animation

  return {
    grid: frames[index % frames.length] ?? figure.pixels,
    palette: { ...figure.palette, ...palette },
    isUp: false,
  }
}

async function picture($: EngineInterface, pet: ActivePet, shape: Shape): Promise<Picture> {
  if (shape === 'avatar') {
    return { grid: downscale(pet.figure.pixels), palette: pet.figure.palette }
  }

  if (shape === 'still') {
    return { grid: staged(pet.figure.pixels, false), palette: pet.figure.palette }
  }

  const walk = canWalk(pet.figure.facing) ? pet.figure.walk : undefined

  if (shape === 'walk' && walk && !(await getPlayback($))) {
    const step = await getStep($)

    return { grid: staged(walk[step % walk.length] ?? pet.figure.pixels, false), palette: pet.figure.palette }
  }

  const { grid, palette, isUp } = await animated($, pet)

  return { grid: shape === 'mini' ? downscale(grid) : staged(grid, isUp), palette }
}

export type ViewOptions = { isFullscreen?: boolean; isMirrored?: boolean }

/** The pet as a place draws it, or undefined where the settings keep it from there. */
export async function viewAt(
  $: EngineInterface,
  place: Place,
  shape: Shape,
  { isFullscreen, isMirrored = false }: ViewOptions = {},
): Promise<PetView | undefined> {
  const pet = await getActivePet($)

  return pet && isShownAt(await getSettings($), place, isFullscreen) ? draw($, pet, shape, isMirrored) : undefined
}

/**
 * The base figure wherever the settings put it: the config dialog's preview.
 * It reads no frame, so the dialog is drawn again only when something in it
 * changes, never under the fingers of someone typing in it.
 */
export async function previewView($: EngineInterface): Promise<PetView | undefined> {
  const pet = await getActivePet($)

  return pet ? draw($, pet, 'still', false) : undefined
}

async function draw($: EngineInterface, pet: ActivePet, shape: Shape, isMirrored: boolean): Promise<PetView> {
  const { grid, palette } = await picture($, pet, shape)
  const speech = shape === 'full' || shape === 'walk' ? (await getSpeech($))?.text : undefined
  const facing = isMirrored ? mirror(grid) : grid

  return { name: pet.figure.name, width: grid[0]?.length ?? 0, rows: rasterize(facing, palette), speech }
}

/**
 * The strolling pet on `layer`, and how far along a stretch of `span` columns
 * it stands; undefined where it strolls on the other layer or not at all.
 */
export async function strollerView(
  $: EngineInterface,
  layer: StrollLayer,
  span: number,
): Promise<{ view: PetView; offset: number } | undefined> {
  if ((await getSettings($)).strollLayer !== layer) {
    return undefined
  }

  const pet = await getActivePet($)
  const { offset, isLeft } = await strollAt($, span)
  const isMirrored = isMirroredWalking(pet?.figure.facing, isLeft)
  const view = await viewAt($, 'underlay', 'walk', { isFullscreen: true, isMirrored })

  return view && { view, offset }
}

/** Where the strolling pet stands in a stretch of `span` columns, and whether it walks left. */
async function strollAt($: EngineInterface, span: number): Promise<{ offset: number; isLeft: boolean }> {
  const lap = Math.max(1, span) * 2
  const position = (await getStep($)) % lap

  return position < lap / 2 ? { offset: position, isLeft: false } : { offset: lap - position, isLeft: true }
}
