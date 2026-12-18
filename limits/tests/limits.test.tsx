import { describe, expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On, SessionRateLimit } from 'claude-code'

const HOUR = 3_600_000

const RUN = {
  command: 'limits',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 },
} as const

const STATUS = {
  plugin: 'limits',
  component: 'StatusLine',
  requestId: 'status',
  props: { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 120 },
} as const

type StatusProps = { text: string | null; maxRows: number; columns: number }

async function start($: Parameters<TestBody>[0], on: On, limits: SessionRateLimit[]) {
  on('command.register', () => ({ value: { command: 'limits' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200_000 }, rateLimits: limits } }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
}

async function statusTexts($: Parameters<TestBody>[0], props: Partial<StatusProps> = {}): Promise<string[]> {
  const ui = await $.ui.mount({ ...STATUS, props: { ...STATUS.props, ...props }, surface: 'terminal' })
  const texts = (await ui.findAll({ type: 'Text' })).map(found => found.text)
  await ui.unmount()

  return texts
}

async function statusText($: Parameters<TestBody>[0], props: Partial<StatusProps> = {}): Promise<string> {
  return (await statusTexts($, props)).join('')
}

function resetIn(hours: number, now = 0): string {
  return new Date(now + hours * HOUR).toISOString()
}

test('a bar is slanted segments: the used ones in the gradient, the free ones dim', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  await start($, on, [{ kind: 'five_hour', percentUsed: 60 }])

  const ui = await $.ui.mount({ ...STATUS, surface: 'terminal' })
  const texts = await ui.findAll({ type: 'Text' })
  await ui.unmount()
  const used = texts.filter(found => found.text === '▰').map(found => String(found.props.color))
  const free = texts.filter(found => found.text === '▱').map(found => String(found.props.color))

  expect(used.length).toBe(free.length * 1.5)
  expect(used[0]).not.toBe(used.at(-1))
  expect(new Set(free).size).toBe(1)
  expect(texts.map(found => found.text).join('')).toMatch(/^5h +▰+▱+ +60%/)
})

test('any use at all shows one segment', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  await start($, on, [{ kind: 'five_hour', percentUsed: 1 }])

  expect(await statusText($)).toContain('▰▱')
})

describe('the status line', () => {
  test('shows both windows as bars with percent and the time to each reset', async ($, on) => {
    const clock = mock.clock(on)
    mock.store(on)
    const now = clock.now()
    await start($, on, [
      { kind: 'seven_day', percentUsed: 18, resetsAt: resetIn(76, now) },
      { kind: 'five_hour', percentUsed: 42.5, resetsAt: resetIn(2.25, now) },
    ])

    const text = await statusText($)

    expect(text.indexOf('5h')).toBeLessThan(text.indexOf('7d'))
    expect(text).toContain('43%')
    expect(text).toContain('18%')
    expect(text).toContain('↻ 2h 15m')
    expect(text).toContain('↻ 3d 4h')
  })

  test('takes new readings as they are measured', async ($, on) => {
    mock.clock(on)
    mock.store(on)
    await start($, on, [])
    expect(await statusText($)).toBe('')

    await $.session.measure({
      context: { window: 200_000 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 91 }],
      changed: ['rateLimits'],
    })

    expect(await statusText($)).toContain('91%')
  })

  test('stacks the windows where they do not fit side by side and the rows are there', async ($, on) => {
    mock.clock(on)
    mock.store(on)
    await start($, on, [
      { kind: 'five_hour', percentUsed: 10 },
      { kind: 'seven_day', percentUsed: 20 },
    ])

    expect(await statusTexts($, { columns: 36 })).not.toContain(' ┊ ')
    expect(await statusTexts($, { columns: 36, maxRows: 1 })).toContain(' ┊ ')
    expect(await statusTexts($, { columns: 120 })).toContain(' ┊ ')
  })

  test('keeps the output of a statusLine command above the bars', async ($, on) => {
    mock.clock(on)
    mock.store(on)
    on('ui.render', { component: 'StatusLine' }, ($, e) => {
      const { Text } = $.ui.resolve(e)

      return <Text>{e.props.text ?? ''}</Text>
    })
    await start($, on, [{ kind: 'five_hour', percentUsed: 30 }])

    const texts = await statusTexts($, { text: 'main · opus' })

    expect(texts[0]).toBe('main · opus')
    expect(texts.join('')).toContain('30%')
  })
})

test('/limits hides and shows the bars, and remembers it', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  await start($, on, [{ kind: 'five_hour', percentUsed: 50 }])

  expect((await $.command.run({ ...RUN })).text).toBe('Limits: hidden.')
  expect(await statusText($)).toBe('')

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(await statusText($)).toBe('')
  expect((await $.command.run({ ...RUN, args: 'on' })).text).toBe('Limits: shown in the status line.')
  expect(await statusText($)).toContain('50%')
})
