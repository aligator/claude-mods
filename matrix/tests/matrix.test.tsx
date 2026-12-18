import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On } from 'claude-code'

const RUN = {
  command: 'matrix',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 },
} as const

const UNDERLAY = {
  plugin: 'matrix',
  component: 'Underlay',
  requestId: 'site:underlay',
  props: { columns: 80, rows: 30, isWorking: false, view: {} },
} as const

const SPACE = 0x20

async function start($: Parameters<TestBody>[0], on: On) {
  on('command.register', () => ({ value: { command: 'matrix' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function fromBase64(text: string): Uint8Array {
  const bytes: number[] = []

  for (let index = 0; index < text.length; index += 4) {
    const values = [...text.slice(index, index + 4)].map(char => ALPHABET.indexOf(char))
    const [first = 0, second = 0, third = -1, fourth = -1] = values
    const triple = (first << 18) | (second << 12) | (Math.max(0, third) << 6) | Math.max(0, fourth)
    bytes.push((triple >> 16) & 255)

    if (third >= 0) {
      bytes.push((triple >> 8) & 255)
    }

    if (fourth >= 0) {
      bytes.push(triple & 255)
    }
  }

  return Uint8Array.from(bytes)
}

/** The glyphs of a Raster's cells, one code point per cell. */
function glyphsOf(cells: string): number[] {
  const words = new Uint32Array(fromBase64(cells).buffer)

  return Array.from({ length: words.length / 3 }, (_, cell) => words[cell * 3] ?? SPACE)
}

function lit(cells: string): number {
  return glyphsOf(cells).filter(glyph => glyph !== SPACE).length
}

test('the rain is a Raster the size of the window, partly lit', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  await start($, on)

  const ui = await $.ui.mount({ ...UNDERLAY, surface: 'terminal' })
  const raster = await ui.find({ type: 'Raster' })
  await ui.unmount()

  expect(raster?.props.columns).toBe(80)
  expect(raster?.props.rows).toBe(30)
  const shown = lit(String(raster?.props.cells))
  expect(shown).toBeGreaterThan(0)
  expect(shown).toBeLessThan(80 * 30)
})

test('the clock moves the rain on with blits, and /matrix off blanks it', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  const blits: string[] = []
  on('ui.blit', (_, e) => {
    blits.push('cells' in e ? e.cells : '')

    return { value: {} }
  })
  await start($, on)
  const ui = await $.ui.mount({ ...UNDERLAY, surface: 'terminal' })

  await clock.advance(1_000)
  expect(blits.length).toBeGreaterThanOrEqual(9)
  expect(blits.at(-1)).not.toBe(blits.at(-2))

  expect((await $.command.run({ ...RUN, args: 'off' })).text).toBe('Matrix: off.')
  expect(lit(blits.at(-1) ?? '')).toBe(0)
  const count = blits.length
  await clock.advance(1_000)
  expect(blits.length).toBe(count)
  await ui.unmount()
})

test('/matrix toggles, and the choice outlives the session', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  await start($, on)

  expect((await $.command.run({ ...RUN })).text).toBe('Matrix: off.')
  expect((await $.command.run({ ...RUN })).text).toContain('Matrix: on.')
  await $.command.run({ ...RUN, args: 'off' })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect((await $.command.run({ ...RUN })).text).toContain('Matrix: on.')
})
