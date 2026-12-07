import { expect, test } from 'claude-code/testing'

import { describeCheckpoint, render } from './checkpoint'

test('describeCheckpoint gives the checkpoint size and age', async () => {
  expect(describeCheckpoint(undefined, 0)).toBe('No background checkpoint yet.')
  expect(describeCheckpoint({ text: 'x', atTokens: 121_400, at: 0 }, 5 * 60_000)).toBe(
    'Background checkpoint: taken at 121k tokens, 5 min ago.',
  )
})

test('render keeps the conversation as text and cuts long tool results', async () => {
  const out = render([
    { uuid: 'u1', role: 'user', text: 'fix the bug', toolUses: [] },
    {
      uuid: 'a1',
      role: 'assistant',
      text: 'Looking.',
      toolUses: [{ tool: 'Bash', input: { command: 'ls' }, text: 'y'.repeat(2_000), isError: false }],
    },
  ] as never)
  expect(out).toContain('USER: fix the bug')
  expect(out).toContain('ASSISTANT: Looking.')
  expect(out).toContain('TOOL CALL Bash: {"command":"ls"}')
  expect(out).toContain('[...500 chars cut]')
})

test('each prompt carries the context usage and the checkpoint state', async ($, on) => {
  on('session.usage', () => ({ value: { context: { tokens: 80_000, window: 1_000_000, percent: 8 } } }) as never)
  on('session.id', () => ({ value: 's1' }) as never)
  on('fs.read', () => {
    throw new Error('ENOENT')
  })
  on('env.get', () => ({ value: '/home/me' }) as never)
  on('clock.now', () => ({ value: 0 }) as never)
  on('ui.status', () => ({ value: undefined }) as never)
  on('prompt.submit', (_, e) => e as never)

  const out = await $.prompt.submit({ text: 'hello' } as never)
  expect(JSON.stringify(out)).toContain(
    'Context window usage: 80k / 1000k tokens (8%), as of the last model response. No background checkpoint yet.',
  )
})
