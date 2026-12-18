import type { EngineInterface, Register } from 'claude-code'

import { limitsBars } from './bars'
import { TICK_MS } from './config'
import { getHidden, getNow, getWindows, loadHidden, setHidden, setWindows, tick } from './state'

async function runLimitsCommand($: EngineInterface, args: string): Promise<string> {
  const wanted = args.trim().toLowerCase()
  const isShown = wanted === 'on' ? true : wanted === 'off' ? false : await getHidden($)
  await setHidden($, !isShown)

  if (!isShown) {
    return 'Limits: hidden.'
  }

  return (await getWindows($)).length > 0
    ? 'Limits: shown in the status line.'
    : 'Limits: shown in the status line once a response reports them (on a Claude subscription).'
}

/**
 * Wiring only: the session's usage figures fill the state, the clock moves
 * the countdowns on, and the status line under the prompt draws the bars,
 * under the output of a `statusLine` command where the settings name one.
 */
export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'limits',
      description: 'Your 5-hour and weekly limits as bars in the status line: toggle, or on / off',
      argumentHint: '[on|off]',
      immediate: true,
    })
    await loadHidden($)
    await tick($)
    await setWindows($, (await $.session.usage()).rateLimits)
    $.clock.every(TICK_MS, () => void tick($))

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      await setWindows($, e.rateLimits)
    }

    return next(e)
  })

  on('command.run', { command: 'limits' }, async ($, e) => ({ text: await runLimitsCommand($, e.args) }))

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const windows = await getWindows($)
    const hasCommand = e.props.text !== null || e.props.isManaged
    const rows = e.props.maxRows - (hasCommand ? 1 : 0)

    if (windows.length === 0 || rows < 1 || (await getHidden($))) {
      return next(e)
    }

    const elements = $.ui.resolve(e)
    const bars = limitsBars(elements, windows, { columns: e.props.columns, rows }, await getNow($))

    if (!hasCommand) {
      return bars
    }

    const { Box } = elements

    return (
      <Box flexDirection="column">
        {await next(e)}
        {bars}
      </Box>
    )
  })
}
