import type { EngineInterface } from 'claude-code'

import { blankCells, rainCells } from './cells'
import { MAX_SIZE, PACE, STORE_KEY } from './config'
import { advance, createRain } from './rain'
import type { Rain } from './rain'

/**
 * The rain on screen: one Raster under the whole window, drawn once by the
 * Underlay hook and then repainted frame by frame with `$.ui.blit`, so the
 * chat in front is never drawn again for it. Its state lives in this module:
 * the render hook and the clock share it, and a reload starting it afresh
 * only starts the rain afresh.
 */

export const RASTER_KEY = 'rain'
const SITE = 'site:underlay'

let rain: Rain | undefined
let isOn = true
let isWorking = false
/** Whether the Raster is up: blits to nothing are skipped until a render puts it back. */
let isMounted = false

export type Size = { columns: number; rows: number }

export function rasterSize(window: Size): Size {
  return {
    columns: Math.max(1, Math.min(MAX_SIZE.columns, window.columns)),
    rows: Math.max(1, Math.min(MAX_SIZE.rows, window.rows)),
  }
}

/** The cells a render draws at `size`, a new rain where the window changed size. */
export function cellsAt(size: Size, isModelWorking: boolean): string {
  if (!rain || rain.columns !== size.columns || rain.rows !== size.rows) {
    rain = createRain(size.columns, size.rows)
  }

  isWorking = isModelWorking
  isMounted = true

  return isOn ? rainCells(rain) : blankCells(size.columns, size.rows)
}

async function paint($: EngineInterface, current: Rain, cells: string): Promise<void> {
  const result = await $.ui.blit({ requestId: SITE, key: RASTER_KEY, columns: current.columns, rows: current.rows, cells })

  if (result.deny) {
    isMounted = false
  }
}

/** One frame: the rain moves on, faster while the model works. */
export async function frame($: EngineInterface): Promise<void> {
  if (rain && isOn && isMounted) {
    advance(rain, isWorking ? PACE.working : PACE.idle)
    await paint($, rain, rainCells(rain))
  }
}

export async function loadSwitch($: EngineInterface): Promise<void> {
  isOn = (await $.store.get(STORE_KEY)) !== false
}

export function isRaining(): boolean {
  return isOn
}

/** Turns the rain on or off, and remembers it for the next session. */
export async function setRaining($: EngineInterface, value: boolean): Promise<void> {
  isOn = value
  await $.store.set(STORE_KEY, value)

  if (rain && isMounted) {
    await paint($, rain, value ? rainCells(rain) : blankCells(rain.columns, rain.rows))
  }
}
