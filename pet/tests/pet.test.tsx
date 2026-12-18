import { describe, expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On } from 'claude-code'

const HOME = '/home/test'
const PETS = `${HOME}/.claude/pets`

const BESIDE = {
  plugin: 'pet',
  component: 'BesidePrompt',
  requestId: 'pet',
  props: { maxColumns: 40, floatRows: 12, floatColumns: 60, isWorking: false, view: {} },
} as const

const RUN = {
  command: 'pet',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 },
} as const

const USAGE = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

/** Answers `$.fs` from a map of path to text, folders implied by the paths. */
function memoryFs(on: On, files = new Map<string, string>()) {
  const childrenOf = (dir: string) => {
    const names = new Map<string, 'file' | 'dir'>()

    for (const path of files.keys()) {
      if (path.startsWith(`${dir}/`)) {
        const [name = '', ...deeper] = path.slice(dir.length + 1).split('/')
        names.set(name, deeper.length > 0 ? 'dir' : 'file')
      }
    }

    return [...names].map(([name, kind]) => ({ name, kind, size: 0, mtimeMs: 0, isLink: false }))
  }

  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? HOME : undefined }))
  on('fs.read', (_, e) => {
    const text = files.get(e.path)

    if (text === undefined) {
      throw new Error(`${e.path} failed: ENOENT`)
    }

    return { value: text }
  })
  on('fs.write', (_, e) => {
    files.set(e.path, e.text)

    return { value: undefined }
  })
  on('fs.remove', (_, e) => {
    files.delete(e.path)

    return { value: undefined }
  })
  on('fs.exists', (_, e) => ({ value: files.has(e.path) || childrenOf(e.path).length > 0 }))
  on('fs.list', (_, e) => ({ value: childrenOf(e.path) }))

  return files
}

type Reply = Record<string, unknown>

/** Answers the generator, the remarks and the designer. */
type Answers = { generate: () => Reply; remark?: () => Reply; design?: () => Reply }

/** A figure the designer could answer: a 16 x 12 blob with eyes. */
const DESIGNED = {
  personality: 'rolig og vennlig',
  palette: [
    { key: 'b', color: '#4fa3ff' },
    { key: 'e', color: '#111111' },
  ],
  pixels: Array.from({ length: 12 }, (_, row) => (row === 4 ? '..bbebbbbebb....' : '..bbbbbbbbbbbb..')),
  facing: 'left',
  walk: [
    Array.from({ length: 12 }, () => 'bbbbbbbbbbbb....'),
    Array.from({ length: 12 }, () => '....bbbbbbbbbbbb'),
  ],
}

/** Answers the generator, the remarks and the designer, and counts what each was asked. */
function scriptedModel(on: On, answers: Answers) {
  const asked = { remark: 0, generate: 0, design: 0, prompts: [] as string[] }

  on('model.complete', (_, e) => {
    asked.prompts.push(String(e.prompt ?? ''))
    const system = String(e.system ?? '')
    const isDesign = system.includes('Design a small') || system.includes('revising an existing character')
    const kind = system.includes('You speak for') ? 'remark' : isDesign ? 'design' : 'generate'
    asked[kind] += 1
    const answer =
      kind === 'design'
        ? (answers.design ?? (() => DESIGNED))()
        : kind === 'remark'
          ? (answers.remark ?? (() => ({ say: '' })))()
          : answers.generate()

    return { value: { isAnswered: true, text: JSON.stringify(answer), usage: USAGE } }
  })

  return asked
}

/** A model that draws nothing usable. */
const QUIET: Answers = { generate: () => ({}) }

/** A generator's answer: a block of its own color swaying left and right, plain to see. */
function wave(description: string, color = '#ff3366') {
  const frame = (row: string) => Array.from({ length: 10 }, () => row)

  return {
    description,
    fps: 4,
    loops: 2,
    extraColors: [{ key: 'h', color }],
    frames: [frame('hhhhhh......'), frame('......hhhhhh')],
  }
}

/** A cached animation as the cache keeps it on disk, and its catalog entry. */
function cache(files: Map<string, string>, id: string, color: string, moment: string, uses = 3) {
  const { description, fps, loops, frames } = wave(id, color)
  const animation = { id, description, moment, fps, loops, palette: { h: color }, frames, createdAt: 0 }
  files.set(`${PETS}/pixel/animations/${id}.json`, JSON.stringify(animation))

  return { id, description, moment, uses, lastUsedAt: 0 }
}

/** The prompts the generator was given. */
const drawnFrom = (asked: { prompts: string[] }) => asked.prompts.filter(prompt => prompt.includes('The character, frame 0'))

/** Whether the pet beside the prompt shows `color` now. */
async function showsColor($: Parameters<TestBody>[0], color: string): Promise<boolean> {
  const ui = await $.ui.mount({ ...BESIDE, surface: 'terminal' })
  const texts = await ui.findAll({ type: 'Text' })
  await ui.unmount()

  return texts.some(found => [found.props.color, found.props.backgroundColor].includes(color))
}

/** The engine beneath a turn: a tool call that runs, and the turn's end. */
function turnEngine(on: On) {
  on('tool.call', () => ({ result: 'ok', text: 'ok' }) as never)
  on('turn.complete', (_, e) => ({ text: e.answer }))
}

const endOfTurn = { answer: 'Done.', durationMs: 20_000, isAborted: false, turnId: 't1', reason: 'answer' } as const

async function start($: Parameters<TestBody>[0], on: On) {
  on('command.register', () => ({ value: { command: 'pet' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
}

const catalogOf = (files: Map<string, string>, slug = 'pixel') =>
  JSON.parse(files.get(`${PETS}/${slug}/animations/index.json`) ?? '{"entries":[]}') as {
    entries: { id: string; moment: string; uses: number; lastUsedAt: number }[]
  }

describe('pets as folders', () => {
  test('a first start creates the default pet from its template', async ($, on) => {
    mock.clock(on)
    mock.store(on)
    const files = memoryFs(on)
    scriptedModel(on, QUIET)
    await start($, on)

    const figure = JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}')
    expect(figure.name).toBe('Pixel')
    expect(figure.pixels).toHaveLength(10)

    const status = await $.command.run({ ...RUN, args: 'status' })
    expect(status.text).toContain(`Pixel (pixel) in ${PETS}/pixel`)
  })

  test('the profile 0.1 kept becomes a pet folder', async ($, on) => {
    mock.clock(on)
    mock.store(on, { profile: { name: 'Mons', species: 'frog', personality: 'grumpy', chattiness: 0 } })
    const files = memoryFs(on)
    scriptedModel(on, QUIET)
    await start($, on)

    const figure = JSON.parse(files.get(`${PETS}/mons/pet.json`) ?? '{}')
    expect(figure.personality).toBe('grumpy')
    expect(figure.pixels[2]).toBe('.weewbbweew.')
  })

  test('/pet new draws a pet from its description; /pet use switches back', async ($, on) => {
    const clock = mock.clock(on)
    mock.store(on)
    const files = memoryFs(on)
    const asked = scriptedModel(on, QUIET)
    await start($, on)

    await $.command.run({ ...RUN, args: 'new Ugla en liten ugle med briller' })
    await clock.settle()
    expect(asked.design).toBe(1)
    expect(JSON.parse(files.get(`${PETS}/ugla/pet.json`) ?? '{}').pixels).toHaveLength(12)
    expect((await $.command.run({ ...RUN, args: 'list' })).text).toContain('* Ugla (ugla)')
    await $.command.run({ ...RUN, args: 'use pixel' })
    expect((await $.command.run({ ...RUN, args: 'list' })).text).toContain('* Pixel (pixel)')
  })
})

test('a renamed pet keeps its folder, is listed and found by its new name', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  scriptedModel(on, QUIET)
  await start($, on)

  await $.command.run({ ...RUN, args: 'name Mons' })
  await $.command.run({ ...RUN, args: 'new Pixel en hund' })
  await clock.settle()
  expect(files.has(`${PETS}/pixel-2/pet.json`)).toBe(true)

  await $.command.run({ ...RUN, args: 'use mons' })
  const list = (await $.command.run({ ...RUN, args: 'list' })).text
  expect(list).toContain('* Mons (pixel)')
  expect(list).toContain('  Pixel (pixel-2)')
})

describe('the animation cache', () => {
  test('a kind of moment with no animation draws one and plays it; later ones play at once while more are drawn, up to three', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    const files = memoryFs(on)
    const colors = ['#ff3366', '#33ff99', '#3366ff', '#ffcc00', '#cc66ff']
    let count = 0
    const asked = scriptedModel(on, {
      generate: () => {
        count += 1

        return wave(`trick ${count}`, colors[count - 1])
      },
    })
    await start($, on)
    await clock.settle()

    expect(asked.generate).toBe(1)
    expect(catalogOf(files).entries.map(entry => entry.moment)).toEqual(['greeting'])
    expect(await showsColor($, '#ff3366')).toBe(true)

    const pat = async () => {
      await clock.advance(5_000)
      await $.command.run({ ...RUN, args: 'pat' })
      await clock.settle()
    }

    await pat()
    expect(asked.generate).toBe(2)
    expect(await showsColor($, '#33ff99')).toBe(true)

    await pat()
    expect(asked.generate).toBe(3)
    expect(await showsColor($, '#33ff99')).toBe(true)
    expect(drawnFrom(asked).at(-1)).toContain('- trick 2')

    await pat()
    expect(asked.generate).toBe(4)
    expect(await showsColor($, '#3366ff')).toBe(true)

    await pat()
    expect(asked.generate).toBe(4)
    expect(catalogOf(files).entries.filter(entry => entry.moment === 'petted')).toHaveLength(3)
    expect(await showsColor($, '#3366ff')).toBe(false)
  })

  test('a full kind of moment gets a fresh animation at most every 15 minutes, in place of its most played', async ($, on) => {
    const clock = mock.clock(on, { now: 20 * 60_000 })
    mock.store(on)
    const files = memoryFs(on)
    const entries = [
      cache(files, 'p1', '#111111', 'petted', 5),
      cache(files, 'p2', '#222222', 'petted', 9),
      cache(files, 'p3', '#333333', 'petted', 2),
    ]
    files.set(`${PETS}/pixel/animations/index.json`, JSON.stringify({ entries }))
    let count = 0
    const asked = scriptedModel(on, { generate: () => wave(`fresh ${(count += 1)}`) })
    await start($, on)
    await clock.settle()
    expect(asked.generate).toBe(1)

    await $.command.run({ ...RUN, args: 'pat' })
    await clock.settle()
    const petted = catalogOf(files).entries.filter(entry => entry.moment === 'petted').map(entry => entry.id)

    expect(asked.generate).toBe(2)
    expect(petted).toHaveLength(3)
    expect(petted).not.toContain('p2')
    expect(files.has(`${PETS}/pixel/animations/p2.json`)).toBe(false)

    await clock.advance(60_000)
    await $.command.run({ ...RUN, args: 'pat' })
    await clock.settle()
    expect(asked.generate).toBe(2)
  })

  test('past 24 animations the least used goes first, and animations with no kind of moment are dropped', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    const files = memoryFs(on)
    const entries = Array.from({ length: 24 }, (_, index) =>
      cache(files, `old-${index}`, '#123456', 'done', index === 7 ? 1 : 5),
    )
    files.set(`${PETS}/pixel/animations/old-tagged.json`, '{"id":"old-tagged","tags":["happy"],"frames":[["b"]]}')
    files.set(
      `${PETS}/pixel/animations/index.json`,
      JSON.stringify({ entries: [...entries, { id: 'old-tagged', description: 'x', tags: [], uses: 9, lastUsedAt: 0 }] }),
    )
    scriptedModel(on, { generate: () => wave('spins around') })
    await start($, on)
    await clock.settle()

    const ids = catalogOf(files).entries.map(entry => entry.id)
    expect(ids).toHaveLength(24)
    expect(ids).not.toContain('old-7')
    expect(ids).not.toContain('old-tagged')
    expect(files.has(`${PETS}/pixel/animations/old-7.json`)).toBe(false)
    expect(files.has(`${PETS}/pixel/animations/old-tagged.json`)).toBe(false)
    expect(ids.some(id => id.startsWith('spins-around-'))).toBe(true)
  })

  test('a drawing with nothing usable in it is not cached', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    const files = memoryFs(on)
    scriptedModel(on, {
      generate: () => ({ description: 'broken', fps: 2, loops: 1, extraColors: [], frames: [['zzzz']] }),
    })
    await start($, on)
    await clock.settle()

    expect(catalogOf(files).entries).toHaveLength(0)
  })

  test('a new animation is drawn from what is going on, for the pet in front of it', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    memoryFs(on)
    turnEngine(on)
    let drawing: Reply = {}
    const asked = scriptedModel(on, { generate: () => drawing })
    await start($, on)
    await clock.settle()
    await clock.advance(6_000)

    drawing = wave('peers along')
    await $.tool.call({ tool: 'Bash', command: 'git diff --stat' })
    await clock.settle()

    expect(drawnFrom(asked).at(-1)).toContain('What is going on (working): Bash: git diff --stat')
  })

  test('a drawing that barely moves is asked for once more, then dropped', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    const files = memoryFs(on)
    const still = wave('stares')
    const asked = scriptedModel(on, { generate: () => ({ ...still, frames: [still.frames[0], still.frames[0]] }) })
    await start($, on)
    await clock.settle()

    expect(asked.generate).toBe(2)
    expect(asked.prompts.at(-1)).toContain('barely moved')
    expect(catalogOf(files).entries).toHaveLength(0)
  })
})

describe('how often the pet moves', () => {
  test('while nothing happens it fidgets with an animation it has, awake ones only, asking no model', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    const files = memoryFs(on)
    const entries = [cache(files, 'naps', '#3366ff', 'sleeping'), cache(files, 'stretches', '#33ff99', 'done')]
    files.set(`${PETS}/pixel/animations/index.json`, JSON.stringify({ entries }))
    const asked = scriptedModel(on, QUIET)
    await start($, on)
    await clock.settle()
    const modelCalls = asked.remark + asked.generate
    const seen = new Set<string>()

    for (let second = 0; second < 95; second += 1) {
      await clock.advance(1_000)

      for (const color of ['#33ff99', '#3366ff']) {
        if (await showsColor($, color)) {
          seen.add(color)
        }
      }
    }

    expect([...seen]).toEqual(['#33ff99'])
    expect(asked.remark + asked.generate).toBe(modelCalls)
    expect(catalogOf(files).entries.map(entry => entry.uses)).toEqual([3, 3])
  })

  test('an animation for the work plays on while the turn lasts, and stops with it', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    memoryFs(on)
    turnEngine(on)
    let drawing: Reply = {}
    const asked = scriptedModel(on, { generate: () => drawing })
    await start($, on)
    await clock.settle()
    await clock.advance(6_000)

    drawing = wave('types along', '#33ff99')
    await $.tool.call({ tool: 'Bash', command: 'ls' })
    await clock.settle()
    expect(asked.generate).toBe(2)

    await clock.advance(20_000)
    expect(await showsColor($, '#33ff99')).toBe(true)

    drawing = {}
    await $.turn.complete({ ...endOfTurn })
    await clock.advance(1_000)
    expect(await showsColor($, '#33ff99')).toBe(false)
  })

  test('it speaks only as often as its chattiness says, and asks no model otherwise', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    memoryFs(on)
    const asked = scriptedModel(on, { ...QUIET, remark: () => ({ say: 'Mjau, det kiler!' }) })
    await start($, on)
    await $.command.run({ ...RUN, args: 'chat 0' })
    await clock.settle()
    const before = asked.remark

    for (let pat = 0; pat < 3; pat += 1) {
      await $.command.run({ ...RUN, args: 'pat' })
      await clock.settle()
    }

    expect(asked.remark).toBe(before)

    await $.command.run({ ...RUN, args: 'chat 100' })
    await $.command.run({ ...RUN, args: 'pat' })
    await clock.settle()

    expect(asked.remark).toBe(before + 1)
    const ui = await $.ui.mount({ ...BESIDE, surface: 'terminal' })
    expect(await ui.find({ type: 'Text', text: /det kiler/ })).toBeDefined()
    await ui.unmount()
  })
})

test('/pet hide draws nothing beside the prompt', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  memoryFs(on)
  scriptedModel(on, QUIET)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })
  await start($, on)
  await $.command.run({ ...RUN, args: 'hide' })

  const ui = await $.ui.mount({ ...BESIDE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})

const DIALOG = {
  plugin: 'pet',
  component: 'Pane',
  requestId: 'pet-config',
  props: {
    title: 'Pixel: innstillinger',
    isFocused: true,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

test('/pet with no arguments opens it, and its place is chosen there', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  memoryFs(on)
  scriptedModel(on, QUIET)
  const opened: string[] = []
  on('ui.open', (_, e) => {
    opened.push(e.id)

    return { value: { isPlaced: true } }
  })
  on('ui.close', () => ({ value: undefined }))
  await start($, on)

  await $.command.run({ ...RUN })
  expect(opened).toContain('pet-config')

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...DIALOG, surface })
    expect((await ui.find({ key: 'name' }))?.text).toBe('Pixel')
    await ui.unmount()
  }

  const ui = await $.ui.mount({ ...DIALOG, surface: 'terminal' })
  await ui.select({ key: 'place', value: 'pane' })
  await ui.unmount()

  expect(opened).toContain('pet')
  expect((await $.command.run({ ...RUN, args: 'place' })).text).toContain('* pane')
})

test('the name field holds the pet\'s name, and Enter renames it', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  scriptedModel(on, QUIET)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await start($, on)
  await $.command.run({ ...RUN })

  const ui = await $.ui.mount({ ...DIALOG, surface: 'terminal' })
  expect((await ui.find({ key: 'name' }))?.text).toBe('Pixel')
  await ui.input({ key: 'name', text: 'Mons', kind: 'change' })
  await ui.input({ key: 'name', text: 'Mons' })
  expect((await ui.find({ key: 'name' }))?.text).toBe('Mons')
  await ui.unmount()

  expect(JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}').name).toBe('Mons')
})

test('a name typed in the dialog outlives its redraws and makes a pet', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  memoryFs(on)
  scriptedModel(on, QUIET)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await start($, on)
  await $.command.run({ ...RUN })

  const ui = await $.ui.mount({ ...DIALOG, surface: 'terminal' })
  await ui.input({ key: 'new-name', text: 'Ugla', kind: 'change' })
  await clock.advance(5_000)
  expect((await ui.find({ key: 'new-name' }))?.text).toBe('Ugla')

  await ui.input({ key: 'new-look', text: 'en ugle med briller', kind: 'change' })
  await ui.input({ key: 'new-look', text: 'en ugle med briller' })
  await clock.settle()
  expect((await ui.find({ type: 'Text', text: /drawn and chosen/ }))?.text).toBe('Ugla is drawn and chosen.')
  await ui.unmount()

  expect((await $.command.run({ ...RUN, args: 'list' })).text).toContain('* Ugla (ugla)')
})

test('a pet the designer cannot draw says so, and nothing is made', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  scriptedModel(on, { ...QUIET, design: () => ({ personality: '', palette: [], pixels: [] }) })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await start($, on)
  await $.command.run({ ...RUN })

  const ui = await $.ui.mount({ ...DIALOG, surface: 'terminal' })
  await ui.input({ key: 'new-name', text: 'Rar', kind: 'change' })
  await ui.input({ key: 'new-look', text: 'noe helt ubeskrivelig' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /Could not draw/ })).toBeDefined()
  await ui.unmount()

  expect(files.has(`${PETS}/rar/pet.json`)).toBe(false)
})

test('the avatar stands in front of a reply only once it is switched on', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  memoryFs(on)
  scriptedModel(on, QUIET)
  await start($, on)
  const REPLY = {
    plugin: 'pet',
    component: 'AssistantMessage',
    requestId: 'message-1',
    props: { text: 'Hei', isFirstOfReply: true },
  } as const

  const before = await $.ui.mount({ ...REPLY, surface: 'terminal' })
  expect(await before.find({ type: 'Text', text: /▀|▄/ })).toBeUndefined()
  await before.unmount()

  await $.command.run({ ...RUN, args: 'place reply' })
  const after = await $.ui.mount({ ...REPLY, surface: 'terminal' })
  expect(await after.find({ type: 'Text', text: /▀|▄/ })).toBeDefined()
  await after.unmount()
})

test('the strolling pet walks behind the text or in front of it, never both', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  memoryFs(on)
  scriptedModel(on, QUIET)
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
})
  await start($, on)
  await $.command.run({ ...RUN, args: 'place underlay' })
  const UNDERLAY = {
    plugin: 'pet',
    component: 'Underlay',
    requestId: 'site:underlay',
    props: { columns: 120, rows: 40, isWorking: false, view: {} },
  } as const
  const drawsPet = async (site: typeof BESIDE | typeof UNDERLAY) => {
    const ui = await $.ui.mount({ ...site, surface: 'terminal' })
    const found = await ui.find({ type: 'Text', text: /▀|▄/ })
    await ui.unmount()

    return found !== undefined
  }

  expect(await drawsPet(UNDERLAY)).toBe(true)
  expect(await drawsPet(BESIDE)).toBe(false)

  await $.command.run({ ...RUN, args: 'layer front' })
  expect(await drawsPet(UNDERLAY)).toBe(false)
  expect(await drawsPet(BESIDE)).toBe(true)
})

test('a pet drawn anew from the look field keeps its name and loses its old animations', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  const asked = scriptedModel(on, QUIET)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await start($, on)
  files.set(`${PETS}/pixel/animations/index.json`, JSON.stringify([{ id: 'old', description: 'old', tags: [], uses: 1, lastUsedAt: 0 }]))
  await $.command.run({ ...RUN })

  const ui = await $.ui.mount({ ...DIALOG, surface: 'terminal' })
  await ui.input({ key: 'look', text: 'en blå blob med øyne' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: 'Pixel is drawn anew.' })).toBeDefined()
  expect((await ui.find({ key: 'look' }))?.text).toBe('en blå blob med øyne')
  await ui.unmount()

  const figure = JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}')
  expect(asked.design).toBe(1)
  expect(figure.name).toBe('Pixel')
  expect(figure.look).toBe('en blå blob med øyne')
  expect(figure.pixels[0]).toBe('..bbbbbbbbbbbb..')
  expect((await $.command.run({ ...RUN, args: 'animations' })).text).not.toContain('old')
})

test('a figure walks the way it looks: mirrored only to walk against it', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  scriptedModel(on, QUIET)
  await start($, on)
  const figure = JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}')
  files.set(`${PETS}/pixel/pet.json`, JSON.stringify({ ...figure, pixels: ['b.......', 'b.......'], palette: { b: '#ff0000' } }))
  await $.command.run({ ...RUN, args: 'use pixel' })
  await $.command.run({ ...RUN, args: 'place underlay' })
  const UNDERLAY = {
    plugin: 'pet',
    component: 'Underlay',
    requestId: 'site:underlay',
    props: { columns: 120, rows: 40, isWorking: false, view: {} },
  } as const
  const drawing = async () => {
    const ui = await $.ui.mount({ ...UNDERLAY, surface: 'terminal' })
    const texts = (await ui.findAll({ type: 'Text' })).map(found => found.text)
    await ui.unmount()

    return texts.join('|')
  }

  const asItWas = await drawing()
  await $.command.run({ ...RUN, args: 'facing left' })
  const turned = await drawing()
  await $.command.run({ ...RUN, args: 'facing front' })

  expect(turned).not.toBe(asItWas)
  expect(await drawing()).toBe(asItWas)
  expect(JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}').facing).toBe('front')
})

test('/pet regenerate draws every pet again from its description, with a facing and a walk', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  const asked = scriptedModel(on, QUIET)
  await start($, on)
  await $.command.run({ ...RUN, args: 'new Ugla en ugle' })
  await clock.settle()

  await $.command.run({ ...RUN, args: 'regenerate' })
  await clock.settle()

  expect(asked.design).toBe(3)
  for (const slug of ['pixel', 'ugla']) {
    const figure = JSON.parse(files.get(`${PETS}/${slug}/pet.json`) ?? '{}')
    expect(figure.facing).toBe('left')
    expect(figure.walk).toHaveLength(2)
  }
  const designed = asked.prompts.filter(prompt => prompt.startsWith('Name:'))
  expect(designed.some(prompt => prompt.startsWith('Name: Pixel\nWhat it looks like: cat\nPersonality: curious'))).toBe(true)
  expect(designed.every(prompt => prompt.includes('try this rather than the obvious'))).toBe(true)
  expect(asked.prompts.filter(prompt => prompt.startsWith('Name:')).some(prompt => prompt.includes('..'))).toBe(false)
})

test('a figure facing the viewer gets no walk cycle, even when the designer draws one', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  scriptedModel(on, { ...QUIET, design: () => ({ ...DESIGNED, facing: 'front' }) })
  await start($, on)

  await $.command.run({ ...RUN, args: 'new Mons en katt forfra' })
  await clock.settle()

  const figure = JSON.parse(files.get(`${PETS}/mons/pet.json`) ?? '{}')
  expect(figure.facing).toBe('front')
  expect(figure.walk).toBeUndefined()
})

test('/pet regenerate with a name draws that pet alone again', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  const asked = scriptedModel(on, QUIET)
  await start($, on)
  await $.command.run({ ...RUN, args: 'new Ugla en ugle' })
  await clock.settle()
  const ugla = files.get(`${PETS}/ugla/pet.json`)

  await $.command.run({ ...RUN, args: 'regenerate pixel' })
  await clock.settle()

  expect(asked.design).toBe(2)
  expect(asked.prompts.at(-1)).toContain('What it looks like: cat')
  expect(JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}').facing).toBe('left')
  expect(files.get(`${PETS}/ugla/pet.json`)).toBe(ugla)
})

test('/pet redraw with a change adjusts the drawing it has, keeping the rest and who it is', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  const entries = [cache(files, 'hops', '#33ff99', 'done')]
  files.set(`${PETS}/pixel/animations/index.json`, JSON.stringify({ entries }))
  const asked = scriptedModel(on, QUIET)
  await start($, on)
  await clock.settle()
  const before = JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}')

  await $.command.run({ ...RUN, args: 'redraw with a red scarf' })
  await clock.settle()
  const after = JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}')
  const prompt = asked.prompts.at(-1) ?? ''

  expect(asked.design).toBe(1)
  expect(prompt).toContain(`The figure now:\n${before.pixels.join('\n')}`)
  expect(prompt).toContain('Change: with a red scarf')
  expect(after.look).toBe(`${before.look}; with a red scarf`)
  expect(after.name).toBe(before.name)
  expect(after.personality).toBe(before.personality)
  expect(after.pixels).toEqual(DESIGNED.pixels)
  expect(catalogOf(files).entries).toHaveLength(0)
})

test('a drawing that fails is asked for once more, and the reply it could not use is kept', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  let designs = 0
  const asked = scriptedModel(on, {
    ...QUIET,
    design: () => (++designs === 1 ? { personality: '', facing: 'front', palette: [], pixels: [], walk: [] } : DESIGNED),
  })
  await start($, on)

  await $.command.run({ ...RUN, args: 'regenerate pixel' })
  await clock.settle()

  expect(asked.design).toBe(2)
  expect(files.get(`${PETS}/.designer-rejected.txt`)).toContain('the reply had no valid colors')
  expect(JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}').facing).toBe('left')
})

test('a pet with no description is not drawn again, and is told how to get one', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  const files = memoryFs(on)
  const asked = scriptedModel(on, QUIET)
  await start($, on)
  const { look: _, ...figure } = JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}')
  files.set(`${PETS}/pixel/pet.json`, JSON.stringify(figure))

  const answer = (await $.command.run({ ...RUN, args: 'regenerate pixel' })).text

  expect(answer).toContain('/pet look')
  expect(asked.design).toBe(0)
})
