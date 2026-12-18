import type { Register } from 'claude-code'

import { startPets } from './activation'
import { runPetCommand } from './commands'
import { DIALOG_PANE, PET_PANE, TICK_MS } from './config'
import { dialogTree } from './dialog/draw'
import { checkIdle, endTurn, noteMoment } from './director/director'
import { done, greeting, listening, trouble, working } from './director/moments'
import { beat } from './stage/player'
import { strollerView, viewAt } from './stage/view'
import { band, besidePrompt, inFront, pane, strollerInFront, underlay } from './ui/sites'

/**
 * Wiring only: session events become moments for the director, the clock
 * drives the player, and each place the pet can show at draws its view.
 */
export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'pet',
      description: 'Your own pixel pet: settings without arguments, or a subcommand',
      argumentHint: '[pat|feed|place|layer|list|new|use|name|personality|look|redraw|facing|regenerate|animations|clear|chat|hide|show|status|help]',
      immediate: true,
    })
    await startPets($)

    $.clock.every(TICK_MS, () => {
      void beat($)
      void checkIdle($)
    })
    await noteMoment($, greeting())

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (!e.isMeta && !e.command) {
      await noteMoment($, listening(e.text))
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    await noteMoment($, working(String(e.tool), e))
    const ran = await next(e)

    if ('isError' in ran && ran.isError) {
      await noteMoment($, trouble(String(e.tool), ran.text))
    }

    return ran
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      await endTurn($)
    }

    if (e.agentId === undefined && e.reason === 'answer' && !e.isAborted) {
      await noteMoment($, done(e.answer, e.durationMs))
    }

    return next(e)
  })

  on('command.run', { command: 'pet' }, async ($, e) => ({ text: await runPetCommand($, e.args) }))

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const view = await viewAt($, 'beside', 'full', { isFullscreen: true })

    if (view) {
      return besidePrompt($.ui.resolve(e), view, e.props)
    }

    const { floatColumns, floatRows } = e.props
    const span = Math.floor(floatColumns * 0.4)
    const stroller = await strollerView($, 'front', span)

    if (!stroller) {
      return next(e)
    }

    const right = Math.max(0, Math.min(floatColumns - stroller.view.width, 2 + span - stroller.offset))
    const bottom = Math.max(0, Math.min(floatRows - stroller.view.rows.length, Math.floor(floatRows / 3)))

    return strollerInFront($.ui.resolve(e), stroller.view, { right, bottom })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const view = e.props.hasSurvey
      ? undefined
      : await viewAt($, 'band', 'full', { isFullscreen: e.viewport?.isFullscreen })

    return view ? band($.ui.resolve(e), view) : next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PET_PANE }, async ($, e) => {
    const { Text } = $.ui.resolve(e)
    const view = await viewAt($, 'pane', 'full')

    return view ? pane($.ui.resolve(e), view, e.props.bodyColumns) : <Text dimColor>(skjult)</Text>
  })

  on('ui.render', { component: 'Pane', requestId: DIALOG_PANE }, async ($, e) => dialogTree($, $.ui.resolve(e)))

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const isReplyStart = e.props.isFirstOfReply && !e.props.isSummary
    const view = isReplyStart ? await viewAt($, 'reply', 'avatar') : undefined

    return view ? inFront($.ui.resolve(e), view, await next(e)) : next(e)
  })

  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    const view = await viewAt($, 'spinner', 'mini')

    return view ? inFront($.ui.resolve(e), view, await next(e)) : next(e)
  })

  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    const span = Math.floor(e.props.columns * 0.4)
    const stroller = await strollerView($, 'behind', span)

    if (!stroller) {
      return next(e)
    }

    const left = Math.max(0, e.props.columns - span - stroller.view.width - 2 + stroller.offset)
    const top = Math.max(0, Math.floor(e.props.rows / 3))

    return underlay($.ui.resolve(e), stroller.view, { left, top })
  })
}
