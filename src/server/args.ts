import type { KiroConfig } from "./config.js";

export interface BuildArgsInput {
  config: KiroConfig;
  agentName: string;
  prompt: string;
  /** When true, append `--resume` to continue the most recent session in cwd. */
  resume: boolean;
}

/**
 * Build the argv for `kiro-cli chat` in headless mode.
 *
 * Shape:
 *   chat --no-interactive --agent <name>
 *        [--trust-all-tools | --trust-tools=<cats>]
 *        [--effort <level>] [--require-mcp-startup] [--wrap <mode>]
 *        [--resume] [...extraArgs] "<prompt>"
 *
 * The prompt is always the final positional argument.
 */
export function buildKiroArgs(input: BuildArgsInput): string[] {
  const { config, agentName, prompt, resume } = input;
  const args: string[] = ["chat", "--no-interactive"];

  if (agentName) args.push("--agent", agentName);

  if (config.trustAllTools) {
    args.push("--trust-all-tools");
  } else if (config.trustTools.length > 0) {
    args.push(`--trust-tools=${config.trustTools.join(",")}`);
  }

  if (config.effort) args.push("--effort", config.effort);
  if (config.requireMcpStartup) args.push("--require-mcp-startup");
  if (config.wrap) args.push("--wrap", config.wrap);
  if (resume) args.push("--resume");

  if (config.extraArgs.length > 0) args.push(...config.extraArgs);

  args.push(prompt);
  return args;
}

/**
 * Build args for a side command (e.g. `chat --list-models --format json`,
 * `whoami --format json`, `--version`) that never carries the run prompt.
 */
export function buildKiroProbeArgs(subArgs: string[]): string[] {
  return [...subArgs];
}

/**
 * Merge base environment for a Kiro run. Sets KIRO_LOG_NO_COLOR so captured
 * stdout is free of ANSI escapes, then layers the agent's configured env.
 * Uses the host's `~/.kiro` login credentials unless the caller injects
 * KIRO_API_KEY via config.env.
 */
export function buildKiroEnv(
  base: Record<string, string>,
  config: KiroConfig,
): Record<string, string> {
  const env: Record<string, string> = {
    ...base,
    KIRO_LOG_NO_COLOR: "1",
  };
  for (const [key, value] of Object.entries(config.env)) {
    if (typeof value === "string") env[key] = value;
  }
  return env;
}
