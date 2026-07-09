import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { KiroConfig } from "./config.js";

/**
 * The subset of the Kiro custom-agent config schema this adapter generates.
 * See https://kiro.dev/docs/cli/custom-agents/configuration-reference/
 */
export interface KiroAgentConfigFile {
  name: string;
  description?: string;
  model?: string;
  tools: string[];
  allowedTools?: string[];
  prompt?: string;
}

/**
 * Sanitize an arbitrary id into a safe Kiro agent name / filename.
 * Kiro derives the agent name from the filename, so it must be filesystem safe.
 */
export function sanitizeAgentName(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return cleaned.length > 0 ? cleaned : "agent";
}

/** Resolve the directory Kiro reads global agent configs from. */
export function resolveKiroAgentsDir(config: Pick<KiroConfig, "agentsDir">): string {
  if (config.agentsDir) return path.resolve(config.agentsDir);
  const kiroHome = typeof process.env.KIRO_HOME === "string" && process.env.KIRO_HOME.trim().length > 0
    ? process.env.KIRO_HOME.trim()
    : path.join(os.homedir(), ".kiro");
  return path.join(kiroHome, "agents");
}

/** Derive the Kiro agent name for a Paperclip agent. */
export function resolveKiroAgentName(config: Pick<KiroConfig, "agentName">, agentId: string): string {
  if (config.agentName) return sanitizeAgentName(config.agentName);
  return sanitizeAgentName(`paperclip-${agentId}`);
}

/** Build the Kiro custom-agent config object (pure, no I/O). */
export function buildKiroAgentConfig(input: {
  name: string;
  model: string;
  tools: string[];
  allowedTools: string[];
  instructionsFilePath: string;
}): KiroAgentConfigFile {
  const file: KiroAgentConfigFile = {
    name: input.name,
    description: "Managed by Paperclip. Regenerated on every run — edits will be overwritten.",
    tools: input.tools.length > 0 ? input.tools : ["*"],
  };
  if (input.model) file.model = input.model;
  if (input.allowedTools.length > 0) file.allowedTools = input.allowedTools;
  if (input.instructionsFilePath) {
    const abs = path.resolve(input.instructionsFilePath);
    file.prompt = `file://${abs}`;
  }
  return file;
}

export interface WrittenKiroAgentConfig {
  name: string;
  path: string;
  config: KiroAgentConfigFile;
}

/**
 * Generate and persist the Kiro custom-agent config for this run, returning the
 * agent name to pass to `kiro-cli chat --agent <name>` and the file path.
 *
 * The file is written under `$KIRO_HOME/agents` (default `~/.kiro/agents`) so
 * Kiro's global agent resolution finds it. It is regenerated each run and named
 * uniquely per Paperclip agent, so concurrent runs of different agents do not
 * collide.
 */
export async function writeKiroAgentConfig(input: {
  config: KiroConfig;
  agentId: string;
}): Promise<WrittenKiroAgentConfig> {
  const { config, agentId } = input;
  const name = resolveKiroAgentName(config, agentId);
  const dir = resolveKiroAgentsDir(config);
  const filePath = path.join(dir, `${name}.json`);

  const agentConfig = buildKiroAgentConfig({
    name,
    model: config.model,
    tools: config.tools,
    allowedTools: config.allowedTools,
    instructionsFilePath: config.instructionsFilePath,
  });

  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(agentConfig, null, 2)}\n`, "utf8");

  return { name, path: filePath, config: agentConfig };
}
