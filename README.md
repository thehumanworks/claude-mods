# claude-mods

Mods for Claude Code.

<!-- mods:start -->
| Mod | What it does |
| --- | --- |
| [context-meter](./context-meter) | Shows Claude its own context window usage with each prompt and as it climbs during tool use, keeps a rolling background checkpoint, and gives Claude a self_clear tool to clear or compact its own context when it judges best |
| [turn-stats](./turn-stats) | Per-turn usage stats under the last message: tok/s, input/output tokens, cache hit %, total and duration |
<!-- mods:end -->

## Install

At the Claude Code prompt:

```
/plugin install <mod> --marketplace thehumanworks/claude-mods
```

Answer `y` to add the marketplace, then pick a scope (user scope loads the mod in every session). From a shell: `claude plugin install <mod> --marketplace thehumanworks/claude-mods`.

## Development

Each mod is a top-level folder with a `.claude-plugin/plugin.json` (`name`, `description`), a `hooks/` module and `*.test.ts` tests next to it. Check one locally:

```
claude plugin validate ./<mod>
claude plugin test ./<mod>
```

The mod table above and the `plugins` list in `.claude-plugin/marketplace.json` are generated from each mod's `plugin.json`; don't edit them by hand. After adding a mod or changing a description:

```
node scripts/gen-listings.mjs --write
```

CI (`.github/workflows/validate.yml`) checks the listings are current (`--check`), runs the generator's tests, and runs `claude plugin validate` and `claude plugin test` on every mod in the marketplace, on pull requests and pushes to main.
