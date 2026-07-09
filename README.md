# kiro-paperclip-adapter

External [Paperclip](https://github.com/paperclipai/paperclip) adapter plugin for the
**Kiro CLI** (`kiro-cli chat`). Adapter type: `kiro_local`.

It runs a Paperclip agent using the Kiro CLI in headless mode and is distributed as a
standalone npm package — install it on any Paperclip instance with **no core changes**.

## What it does

```bash
kiro-cli chat --no-interactive --agent <name> --trust-all-tools [--effort <level>] [--resume] "<prompt>"
```

- **Model selection** — `chat` has no `--model` flag, so the adapter generates a Kiro
  [custom-agent config](https://kiro.dev/docs/cli/custom-agents/configuration-reference/)
  at `~/.kiro/agents/<name>.json` (honoring `KIRO_HOME`) carrying the chosen `model` and
  tool policy, then invokes `--agent <name>`.
- **Auth** — uses the host's `~/.kiro` credentials from `kiro-cli login`. Set
  `KIRO_API_KEY` in the agent's `env` to use headless API-key auth instead.
- **Session resume** — resumes the per-directory Kiro session with `--resume` when the
  saved cwd matches the current execution workspace.
- **Transcript** — ships a self-contained `ui-parser.js` so the run viewer renders
  Kiro's plain-text output.

### Limitation
Kiro's headless mode emits **plain text** (no JSON stream), so **token usage and cost are
not reported**. Budget tracking for Kiro agents is therefore limited.

## Prerequisites (on the machine running Paperclip)
1. Install the Kiro CLI: `curl -fsSL https://cli.kiro.dev/install | bash`
2. Authenticate: `kiro-cli login` (or provide `KIRO_API_KEY` in the agent `env`).

## Install on your Paperclip

### From npm (recommended, once published)
Paperclip UI → **Settings → Adapters → Install from npm** → `kiro-paperclip-adapter`.

Or via API:
```bash
curl -X POST http://localhost:3100/api/adapters \
  -H "Content-Type: application/json" \
  -d '{"packageName":"kiro-paperclip-adapter"}'
```

### From a local checkout (dev / pre-publish)
```bash
git clone <your-repo> kiro-paperclip-adapter
cd kiro-paperclip-adapter
npm install
npm run build          # produces dist/ (required — the server loads dist)
```
Then register it: Paperclip UI → **Settings → Adapters → Install from local path** →
enter the **absolute** package directory (e.g. `/abs/path/to/kiro-paperclip-adapter`), or
add an entry to `~/.paperclip/adapter-plugins.json`:
```json
[
  {
    "packageName": "kiro-paperclip-adapter",
    "localPath": "/abs/path/to/kiro-paperclip-adapter",
    "type": "kiro_local",
    "installedAt": "2026-07-10T00:00:00.000Z"
  }
]
```
Restart the Paperclip server. It appears in the Add-agent modal as **"Kiro (local)"**.

## Publishing (for the maintainer)
```bash
npm login
npm publish            # runs `prepack` → build; publishes dist/ only
```
The package depends on the published `@paperclipai/adapter-utils`, so it resolves to
built JavaScript on any Paperclip runtime (compiled `npx paperclipai` or the repo's dev
server). If the name is taken, publish under a scope you own
(e.g. `@yourorg/kiro-paperclip-adapter`) by changing `name` in `package.json`.

To share without npm: `npm pack` produces a `.tgz` others can install from a path, or
share the git repo for them to `npm install && npm run build`.

## Configuration (adapterConfig)

| Field | Type | Default | Description |
|---|---|---|---|
| `command` | string | `kiro-cli` | CLI command/path |
| `model` | string | — | Kiro model id (`kiro-cli chat --list-models`). Unset → Kiro default (`auto`) |
| `effort` | string | — | `--effort`: `low`\|`medium`\|`high`\|`xhigh`\|`max` |
| `trustAllTools` | boolean | `true` | Pass `--trust-all-tools` for unattended runs |
| `trustTools` | string[] \| string | — | When `trustAllTools` is false, `--trust-tools=<cats>` (e.g. `read,write,shell`) |
| `tools` | string[] | `["*"]` | Kiro agent config `tools` allow-list |
| `allowedTools` | string[] | — | Kiro agent config `allowedTools` |
| `requireMcpStartup` | boolean | `false` | Pass `--require-mcp-startup` |
| `wrap` | string | `never` | `--wrap` (`always`\|`never`\|`auto`); `""` omits the flag |
| `instructionsFilePath` | string | — | Injected as agent config `prompt` (`file://` URI) |
| `promptTemplate` | string | — | Run prompt template (`{{variable}}`) |
| `agentName` | string | — | Override the generated Kiro agent name |
| `agentsDir` | string | `$KIRO_HOME/agents` or `~/.kiro/agents` | Where the agent config is written |
| `extraArgs` | string[] | — | Extra CLI args before the prompt |
| `env` | object | — | KEY=VALUE env vars (e.g. `KIRO_API_KEY`) |
| `timeoutSec` | number | `0` | Run timeout (0 = none) |
| `graceSec` | number | `20` | SIGTERM grace period |

## Develop
```bash
npm run build       # tsc → dist/ (+ copies ui-parser.js/.d.ts)
npm run typecheck   # tsc --noEmit
npm test            # vitest (62 tests)
```

## License
MIT
