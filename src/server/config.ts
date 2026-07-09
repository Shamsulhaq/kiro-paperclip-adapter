import { asBoolean, asNumber, asString, asStringArray, parseObject } from "@paperclipai/adapter-utils/server-utils";
import { DEFAULT_KIRO_EFFORT } from "../index.js";

/** Kiro reasoning effort levels accepted by `kiro-cli chat --effort`. */
export const KIRO_EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"] as const;
export type KiroEffort = (typeof KIRO_EFFORT_LEVELS)[number];

/** Normalized, fully-defaulted view of a kiro_local agent's adapterConfig. */
export interface KiroConfig {
  command: string;
  model: string;
  effort: string;
  trustAllTools: boolean;
  trustTools: string[];
  tools: string[];
  allowedTools: string[];
  requireMcpStartup: boolean;
  wrap: string;
  instructionsFilePath: string;
  promptTemplate: string;
  agentName: string;
  agentsDir: string;
  cwd: string;
  extraArgs: string[];
  env: Record<string, string>;
  timeoutSec: number;
  graceSec: number;
}

/**
 * Read `trustTools` which may be provided either as a string[] or a
 * comma/space separated string (e.g. "read,write,shell").
 */
function readToolCategories(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[\s,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

/** Read a KEY=VALUE env object, keeping only string values. */
function readEnv(value: unknown): Record<string, string> {
  const record = parseObject(value);
  const env: Record<string, string> = {};
  for (const [key, raw] of Object.entries(record)) {
    if (typeof raw === "string") env[key] = raw;
    else if (typeof raw === "number" || typeof raw === "boolean") env[key] = String(raw);
  }
  return env;
}

/** Validate/normalize the reasoning effort. Unknown values are dropped. */
function readEffort(value: unknown): string {
  const effort = asString(value, DEFAULT_KIRO_EFFORT).trim().toLowerCase();
  if (!effort) return "";
  return (KIRO_EFFORT_LEVELS as readonly string[]).includes(effort) ? effort : "";
}

/** Validate/normalize the wrap mode. Unset defaults to "never"; explicit "" disables the flag. */
function readWrap(value: unknown): string {
  if (value === undefined || value === null) return "never";
  if (typeof value !== "string") return "never";
  const wrap = value.trim().toLowerCase();
  if (wrap === "") return "";
  return ["always", "never", "auto"].includes(wrap) ? wrap : "never";
}

/** Produce a fully-defaulted config from an arbitrary adapterConfig blob. */
export function readKiroConfig(raw: unknown): KiroConfig {
  const config = parseObject(raw);
  const tools = asStringArray(config.tools);
  return {
    command: asString(config.command, "kiro-cli").trim() || "kiro-cli",
    model: asString(config.model, "").trim(),
    effort: readEffort(config.effort),
    trustAllTools: asBoolean(config.trustAllTools, true),
    trustTools: readToolCategories(config.trustTools),
    tools: tools.length > 0 ? tools : ["*"],
    allowedTools: asStringArray(config.allowedTools),
    requireMcpStartup: asBoolean(config.requireMcpStartup, false),
    wrap: readWrap(config.wrap),
    instructionsFilePath: asString(config.instructionsFilePath, "").trim(),
    promptTemplate: asString(config.promptTemplate, "").trim(),
    agentName: asString(config.agentName, "").trim(),
    agentsDir: asString(config.agentsDir, "").trim(),
    cwd: asString(config.cwd, "").trim(),
    extraArgs: asStringArray(config.extraArgs),
    env: readEnv(config.env),
    timeoutSec: Math.max(0, asNumber(config.timeoutSec, 0)),
    graceSec: Math.max(0, asNumber(config.graceSec, 20)),
  };
}
