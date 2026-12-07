import type { EngineInterface, On } from 'claude-code'
import { currentCheckpoint } from './checkpoint'

const TOOL = 'self_clear'

type Pending = { mode: 'clear' | 'compact'; handoff: string; resume: boolean }

const DESCRIPTION = `Reset your own context window when YOU judge it useful: long-term context management is yours to decide, so you need not wait for auto-compaction.

mode "clear" (default): wipes the conversation, like /clear. Your handoff plus the latest background checkpoint (a rolling summary context-meter writes as context grows) is all the fresh session gets, so together they must stand on their own. The checkpoint is attached automatically: your handoff should cover what matters most now and anything since the checkpoint.
mode "compact": summarises the conversation, like /compact; "handoff" becomes the instructions for what the summary must keep.

It runs when this turn ends; calling it ends the turn. With resume true (default) the fresh session starts working from the handoff at once; with false it waits for the person's next message.
Tell the person in one line before calling it, since they lose the visible history.`

async function apply($: EngineInterface, p: Pending) {
  try {
    if (p.mode === 'compact') {
      const r = await $.session.compact({ instructions: p.handoff })
      if (r && 'skip' in r && r.skip) $.ui.toast(`self_clear: compaction skipped: ${r.skip}`)
      return
    }
    const cp = await currentCheckpoint($)
    const text =
      `Handoff written by Claude before it cleared its own context:\n\n${p.handoff}` +
      (cp ? `\n\n--- Older background checkpoint (at ${Math.round(cp.atTokens / 1000)}k tokens; the handoff above wins where they differ) ---\n\n${cp.text}` : '')
    if (p.resume) {
      const r = await $.session.load({ messages: [] })
      if (r.skip !== undefined) return $.ui.toast(`self_clear: clear skipped: ${r.skip}`)
      await $.prompt.submit({ text: `${text}\n\nContinue from this handoff.` })
    } else {
      const r = await $.session.load({ messages: [{ role: 'user', text, toolUses: [] }] })
      if (r.skip !== undefined) $.ui.toast(`self_clear: clear skipped: ${r.skip}`)
    }
  } catch (err) {
    $.ui.toast(`self_clear failed: ${String(err)}`)
  }
}

let pending: Pending | undefined

// An interrupted turn cancels the request: the person may not want it.
export function cancelSelfClearOnAbort($: EngineInterface, reason: string) {
  if (reason === 'aborted' && pending) {
    pending = undefined
    $.ui.toast('self_clear cancelled: the turn was interrupted.')
  }
}

export function registerSelfClear(on: On) {

  on('session.start', async ($, e, next) => {
    const out = await next(e)
    await $.tool.register({
      name: TOOL,
      title: 'Self clear',
      description: DESCRIPTION,
      isDeferred: false,
      inputSchema: {
        type: 'object',
        properties: {
          handoff: { type: 'string', description: 'clear: the full handoff the fresh session starts from. compact: what the summary must keep.' },
          mode: { type: 'string', enum: ['clear', 'compact'], description: 'Default clear.' },
          resume: { type: 'boolean', description: 'Start working from the handoff at once (default true).' },
        },
        required: ['handoff'],
      },
    })
    return out
  })

  on('tool.run', { tool: 'mcp__context-meter__self_clear' }, ($, e) => {
    const input = e.input as { handoff?: unknown; mode?: unknown; resume?: unknown }
    const handoff = typeof input.handoff === 'string' ? input.handoff.trim() : ''
    if (!handoff) return { deny: 'handoff is required and must not be empty.' }
    const mode = input.mode === 'compact' ? 'compact' : 'clear'
    pending = { mode, handoff, resume: input.resume !== false }
    const what = mode === 'compact' ? 'compacted' : 'cleared'
    return {
      result: { scheduled: mode },
      content: [{ type: 'text', text: `Scheduled: the conversation will be ${what} as soon as this turn ends. Your turn is ending now.` }],
      isEnd: true,
    }
  }).catch(() => ({ deny: 'self_clear failed to schedule.' }))

  on('session.state', async ($, e, next) => {
    const out = await next(e)
    if (e.status === 'idle' && pending) {
      const p = pending
      pending = undefined
      void $.clock.sleep(50).then(() => apply($, p))
    }
    return out
  })
}
