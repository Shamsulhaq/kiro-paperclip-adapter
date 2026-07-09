import type { AdapterModel } from "@paperclipai/adapter-utils";

/** Globally-unique adapter type string. */
export const type = "kiro_local";

/** Human-friendly label shown in the Paperclip UI. */
export const label = "Kiro (local)";

/**
 * Default reasoning effort passed to `kiro-cli chat --effort`. Empty string
 * means "do not pass --effort" and let Kiro use its own default.
 */
export const DEFAULT_KIRO_EFFORT = "";

/**
 * Static fallback model list. Kiro's real model catalog is discovered at
 * runtime via `kiro-cli chat --list-models --format json` (see
 * `listKiroModels`), so this stays intentionally small. The `model` field on
 * a Kiro custom-agent config is optional — when unset, Kiro uses its default
 * model — so an empty discovery result is not fatal.
 */
export const models: AdapterModel[] = [];

export const agentConfigurationDoc = `# kiro_local agent configuration

Adapter: kiro_local (external plugin)

Use when:
- You want Paperclip to run the Kiro CLI (\`kiro-cli chat\`) locally as the agent runtime
- The host has already been authenticated with \`kiro-cli login\` (or exposes KIRO_API_KEY)
- You want resumable Kiro sessions across heartbeats via \`--resume\` (per working directory)

Don't use when:
- You need a webhook-style external invocation (use http or openclaw_gateway)
- You only need a one-shot script without an AI coding agent loop (use process)
- The Kiro CLI is not installed or authenticated on the machine that runs Paperclip

How it runs:
- Each run generates a Kiro custom-agent config at \`~/.kiro/agents/<name>.json\`
  (honoring KIRO_HOME) so the chosen \`model\` and tool policy are applied — the
  \`chat\` subcommand has no \`--model\` flag, so the model is set through the agent config.
- Invocation: \`kiro-cli chat --no-interactive --agent <name> --trust-all-tools [--effort <level>] [--resume] "<prompt>"\`
- Output is plain text (Kiro's headless mode does not emit JSON for the chat
  response stream), so token usage and cost are NOT reported by this adapter.

Core fields:
- cwd (string, optional): default absolute working directory fallback for the agent process (created if missing when possible)
- model (string, optional): Kiro model id. When unset, Kiro uses its default model. Use \`kiro-cli chat --list-models\` to inspect available ids.
- effort (string, optional): reasoning effort passed via \`--effort\` (one of low|medium|high|xhigh|max)
- trustAllTools (boolean, optional): pass \`--trust-all-tools\` for unattended runs. Defaults to true.
- trustTools (string[] | string, optional): when trustAllTools is false, auto-approve only these tool categories via \`--trust-tools=...\` (e.g. read,write,shell)
- tools (string[], optional): Kiro agent config \`tools\` allow-list. Defaults to ["*"] so write/shell tools exist for unattended work.
- allowedTools (string[], optional): Kiro agent config \`allowedTools\` (tools usable without prompting)
- requireMcpStartup (boolean, optional): pass \`--require-mcp-startup\` to fail fast if MCP servers cannot connect
- wrap (string, optional): line-wrapping mode passed via \`--wrap\` (always|never|auto). Defaults to "never".
- instructionsFilePath (string, optional): absolute path to a markdown instructions file; injected as the agent config \`prompt\` (file:// URI)
- promptTemplate (string, optional): run prompt template ({{variable}} substitution)
- command (string, optional): defaults to "kiro-cli"
- agentName (string, optional): override the generated Kiro agent name
- agentsDir (string, optional): override the directory the agent config is written to (defaults to \`$KIRO_HOME/agents\` or \`~/.kiro/agents\`)
- extraArgs (string[], optional): additional CLI args appended before the prompt
- env (object, optional): KEY=VALUE environment variables (e.g. KIRO_API_KEY for API-key auth)

Operational fields:
- timeoutSec (number, optional): run timeout in seconds (0 = no timeout)
- graceSec (number, optional): SIGTERM grace period in seconds (default 20)

Notes:
- Sessions are per-directory in Kiro; Paperclip resumes with \`--resume\` when the
  saved session cwd matches the current execution workspace cwd.
- Authentication uses the host's \`~/.kiro\` credentials from \`kiro-cli login\`.
  Set KIRO_API_KEY in \`env\` to use headless API-key auth instead.
`;

export { createServerAdapter } from "./server/index.js";
export { sessionCodec } from "./server/session.js";
