# context-meter

Lets Claude see and manage its own context window.

- **Usage notes.** Each prompt carries a hidden line telling Claude its context usage (`80k / 1000k tokens (8%)`) and the age of its latest checkpoint. During tool use it repeats the line whenever usage crosses a new 10% band, and after every tool call from 80% on. The status line shows `ctx N%`.
- **Background checkpoints.** After a turn that answered, once context is at least 30k tokens and has grown 30k since the last checkpoint, a rolling handoff summary is written in the background to `~/.claude/context-meter/checkpoints/<session>.md` (and `.json`). Each one updates the previous one.
  - On most models it forks the main conversation, which is read from the prompt cache.
  - On Fable and Mythos sessions it never uses the session's model: `claude-sonnet-5-5` gets the previous checkpoint and a trimmed text copy of the conversation since then.
  - Each run's model and token usage is appended to `usage.jsonl` in the same folder.
- **`self_clear` tool.** Claude can clear or compact its own context when it judges a checkpoint useful, without waiting for auto-compaction.
  - `mode: "clear"` wipes the conversation; the fresh session starts from Claude's handoff plus the latest checkpoint, and with `resume: true` (the default) carries on at once.
  - `mode: "compact"` runs a compaction with the handoff as its instructions.
  - It runs when the turn ends. Interrupting the turn cancels it.
- **Compactions** (manual or auto) are told to keep the latest checkpoint's facts.

`CLAUDE_CONFIG_DIR` moves the checkpoint folder along with the rest of Claude Code's config.
