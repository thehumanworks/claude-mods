import type { EngineInterface, Register } from 'claude-code'
import { cancelSelfClearOnAbort, registerSelfClear } from './self-clear'
import { compactInstructions, currentCheckpoint, describeCheckpoint, maybeTakeCheckpoint } from './checkpoint'

const BAND = 10 // re-report during tool use each time usage crosses a new 10% band
const ALWAYS_FROM = 80 // at or above this, report after every tool call

const fmt = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`)

async function reading($: EngineInterface) {
  const { context } = await $.session.usage()
  if (context.tokens === undefined || context.percent === undefined) return undefined
  const pct = context.percent
  $.ui.status(`ctx ${pct}%`)
  return {
    pct,
    text: `Context window usage: ${fmt(context.tokens)} / ${fmt(context.window)} tokens (${pct}%), as of the last model response. ${describeCheckpoint(await currentCheckpoint($), await $.clock.now())} self_clear is yours to use whenever a checkpoint suits you.`,
  }
}

export const register: Register = on => {
  registerSelfClear(on)

  on('turn.complete', async ($, e, next) => {
    const out = await next(e)
    if (e.agentId === undefined) {
      cancelSelfClearOnAbort($, e.reason)
      if (e.reason === 'answer') void maybeTakeCheckpoint($)
    }
    return out
  }).catch(($, e, next) => next(e))
  let lastBand = -1

  on('prompt.submit', async ($, e, next) => {
    const r = await reading($)
    if (!r) return next(e)
    lastBand = Math.floor(r.pct / BAND)
    return next({ ...e, context: [...(e.context ?? []), r.text] })
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny !== undefined) return ran
    const r = await reading($)
    if (!r) return ran
    const band = Math.floor(r.pct / BAND)
    if (band <= lastBand && r.pct < ALWAYS_FROM) return ran
    lastBand = band
    return { ...ran, context: [...(ran.context ?? []), r.text] }
  }).catch(($, e, next) => next(e))

  on('session.compact', async ($, e, next) => {
    if (e.agentId !== undefined || e.trigger === 'precompute') return next(e)
    const out = await next({ ...e, instructions: await compactInstructions($, e.instructions) })
    lastBand = -1
    return out
  }).catch(($, e, next) => next(e))
}
