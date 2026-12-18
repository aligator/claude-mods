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

/** Answers the selector and the generator, and counts what each was asked. */
type Answers = { select: () => Reply; generate: () => Reply; design?: () => Reply }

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

/** Answers the selector, the generator and the designer, and counts what each was asked. */
function scriptedModel(on: On, answers: Answers) {
  const asked = { select: 0, generate: 0, design: 0, prompts: [] as string[] }

  on('model.complete', (_, e) => {
    asked.prompts.push(String(e.prompt ?? ''))
    const system = String(e.system ?? '')
    const kind = system.includes('You direct the animations')
      ? 'select'
      : system.includes('Design a small')
        ? 'design'
        : 'generate'
    asked[kind] += 1
    const answer = kind === 'design' ? (answers.design ?? (() => DESIGNED))() : answers[kind]()

    return { value: { isAnswered: true, text: JSON.stringify(answer), usage: USAGE } }
  })

  return asked
}

/** A model that never asks for a new animation. */
const QUIET: Answers = { select: () => ({ action: 'reuse', id: 'none', brief: '', say: '' }), generate: () => ({}) }

/** A generator's answer: a block of its own color swaying left and right, plain to see. */
function wave(description: string, color = '#ff3366', tags = ['happy']) {
  const frame = (row: string) => Array.from({ length: 10 }, () => row)

  return {
    description,
    tags,
    fps: 4,
    loops: 2,
    extraColors: [{ key: 'h', color }],
    frames: [frame('hhhhhh......'), frame('......hhhhhh')],
  }
}

/** A cached animation as the cache keeps it on disk, and its catalog entry. */
function cache(files: Map<string, string>, id: string, color: string, tags: string[], uses = 3) {
  const { description, fps, loops, frames } = wave(id, color, tags)
  const animation = { id, description, tags, fps, loops, palette: { h: color }, frames, createdAt: 0 }
  files.set(`${PETS}/pixel/animations/${id}.json`, JSON.stringify(animation))

  return { id, description, tags, uses, lastUsedAt: 0 }
}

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
    entries: { id: string; uses: number; lastUsedAt: number }[]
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
    expect(status.text).toContain(`Pixel (pixel) i ${PETS}/pixel`)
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
  test('a moment no cached animation fits draws a new one; a fitting one is reused, never twice running', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    const files = memoryFs(on)
    let selection: Reply = { action: 'create', id: '', brief: 'waves hello', say: '' }
    let drawing = wave('waves hello')
    const asked = scriptedModel(on, { select: () => selection, generate: () => drawing })
    const choicesAsked = () => asked.prompts.filter(prompt => prompt.includes('Animations to choose from'))
    await start($, on)
    await clock.settle()

    const [created] = catalogOf(files).entries
    expect(asked).toMatchObject({ select: 1, generate: 1, design: 0 })
    expect(created?.uses).toBe(1)
    expect(choicesAsked()[0]).toContain('only 0 animations so far: ask for a new one')

    const ui = await $.ui.mount({ ...BESIDE, surface: 'terminal' })
    expect(await ui.find({ type: 'Text', text: /▀/ })).toBeDefined()
    await ui.unmount()

    selection = { action: 'create', id: '', brief: 'spins', say: '' }
    drawing = wave('spins around', '#33ff99')
    await $.command.run({ ...RUN, args: 'pat' })
    await clock.settle()

    expect(choicesAsked()[1]).not.toContain(created?.id ?? '-')
    expect(asked).toMatchObject({ select: 2, generate: 2 })

    selection = { action: 'reuse', id: created?.id ?? '', brief: '', say: '' }
    await $.command.run({ ...RUN, args: 'feed' })
    await clock.settle()

    expect(choicesAsked()[2]).toContain(created?.id ?? '-')
    expect(asked).toMatchObject({ select: 3, generate: 2 })
    expect(catalogOf(files).entries.find(entry => entry.id === created?.id)?.uses).toBe(2)
  })

  test('past 20 animations the least used goes first', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    const files = memoryFs(on)
    const entries = Array.from({ length: 20 }, (_, index) => ({
      id: `old-${index}`,
      description: `old ${index}`,
      tags: [],
      uses: index === 7 ? 1 : 5,
      lastUsedAt: index,
    }))
    files.set(`${PETS}/pixel/animations/index.json`, JSON.stringify({ entries }))
    entries.forEach(entry => files.set(`${PETS}/pixel/animations/${entry.id}.json`, '{}'))
    scriptedModel(on, {
      select: () => ({ action: 'create', id: '', brief: 'spins', say: '' }),
      generate: () => wave('spins around'),
    })
    await start($, on)
    await clock.settle()

    const ids = catalogOf(files).entries.map(entry => entry.id)
    expect(ids).toHaveLength(20)
    expect(ids).not.toContain('old-7')
    expect(files.has(`${PETS}/pixel/animations/old-7.json`)).toBe(false)
    expect(ids.some(id => id.startsWith('spins-around-'))).toBe(true)
  })

  test('a drawing with nothing usable in it is not cached', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    const files = memoryFs(on)
    scriptedModel(on, {
      select: () => ({ action: 'create', id: '', brief: 'glitches', say: '' }),
      generate: () => ({ description: 'broken', tags: [], fps: 2, loops: 1, extraColors: [], frames: [['zzzz']] }),
    })
    await start($, on)
    await clock.settle()

    expect(catalogOf(files).entries).toHaveLength(0)
  })

  test('a drawing that barely moves is asked for once more, then dropped', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    const files = memoryFs(on)
    const still = wave('stares')
    const asked = scriptedModel(on, {
      select: () => ({ action: 'create', id: '', brief: 'stares', say: '' }),
      generate: () => ({ ...still, frames: [still.frames[0], still.frames[0]] }),
    })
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
    const entries = [cache(files, 'naps', '#3366ff', ['sleeping']), cache(files, 'stretches', '#33ff99', ['idle'])]
    files.set(`${PETS}/pixel/animations/index.json`, JSON.stringify({ entries }))
    const asked = scriptedModel(on, QUIET)
    await start($, on)
    await clock.settle()
    const modelCalls = asked.select + asked.generate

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
    expect(asked.select + asked.generate).toBe(modelCalls)
    expect(catalogOf(files).entries.map(entry => entry.uses)).toEqual([3, 3])
  })

  test('an animation for the work plays on while the turn lasts, and stops with it', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    memoryFs(on)
    turnEngine(on)
    let selection: Reply = QUIET.select()
    let drawing: Reply = {}
    const asked = scriptedModel(on, { select: () => selection, generate: () => drawing })
    await start($, on)
    await clock.settle()
    await clock.advance(6_000)

    selection = { action: 'create', id: '', brief: 'types along', say: '' }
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
  expect((await ui.find({ type: 'Text', text: /tegnet og valgt/ }))?.text).toBe('Ugla er tegnet og valgt.')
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
  expect(await ui.find({ type: 'Text', text: /Klarte ikke å tegne/ })).toBeDefined()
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
  expect(await ui.find({ type: 'Text', text: 'Pixel er tegnet på nytt.' })).toBeDefined()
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
  expect(designed.some(prompt => prompt.startsWith('Name: Pixel\nWhat it looks like: katt\nPersonality: nysgjerrig'))).toBe(true)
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
  expect(asked.prompts.at(-1)).toContain('What it looks like: katt')
  expect(JSON.parse(files.get(`${PETS}/pixel/pet.json`) ?? '{}').facing).toBe('left')
  expect(files.get(`${PETS}/ugla/pet.json`)).toBe(ugla)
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
  expect(files.get(`${PETS}/.designer-rejected.txt`)).toContain('ingen gyldige farger')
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
