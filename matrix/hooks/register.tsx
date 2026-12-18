import type { EngineInterface, Register } from 'claude-code'

import { FRAME_MS } from './config'
import { RASTER_KEY, cellsAt, frame, isRaining, loadSwitch, rasterSize, setRaining } from './screen'

async function runMatrixCommand($: EngineInterface, args: string): Promise<string> {
  const wanted = args.trim().toLowerCase()
  const isOn = wanted === 'on' ? true : wanted === 'off' ? false : !isRaining()
  await setRaining($, isOn)

  return isOn
    ? 'Matrix: on. It shows in the fullscreen layout, behind the chat.'
    : 'Matrix: off.'
}

/**
 * Wiring only: the Underlay draws the rain's Raster, the clock moves it on,
 * and `/matrix` switches it.
 */
export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'matrix',
      description: 'Falling-code rain behind the chat: toggle, or on / off',
      argumentHint: '[on|off]',
      immediate: true,
    })
    await loadSwitch($)
    $.clock.every(FRAME_MS, () => void frame($))

    return next(e)
  })

  on('command.run', { command: 'matrix' }, async ($, e) => ({ text: await runMatrixCommand($, e.args) }))

  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    const elements = $.ui.resolve(e)

    if (!('Raster' in elements)) {
      return next(e)
    }

    const { Raster } = elements
    const { columns, rows } = rasterSize(e.props)

    return <Raster key={RASTER_KEY} columns={columns} rows={rows} cells={cellsAt({ columns, rows }, e.props.isWorking)} />
  })
}
