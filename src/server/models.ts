import type { AdapterModel } from "@paperclipai/adapter-utils";
import { runChildProcess } from "@paperclipai/adapter-utils/server-utils";
import { models as staticModels } from "../index.js";

const MODELS_CACHE_TTL_MS = 5 * 60 * 1000;

let cache: { at: number; models: AdapterModel[] } | null = null;

/** Reset the in-memory model cache. Test-only. */
export function resetKiroModelsCacheForTests(): void {
  cache = null;
}

function toModel(id: string, label?: string): AdapterModel {
  const trimmed = id.trim();
  return { id: trimmed, label: (label ?? trimmed).trim() || trimmed };
}

function extractFromObject(record: Record<string, unknown>): AdapterModel | null {
  const idRaw =
    record.model_id ?? record.id ?? record.modelId ?? record.model ?? record.model_name ?? record.name ?? record.value;
  if (typeof idRaw !== "string" || idRaw.trim().length === 0) return null;
  const labelRaw = record.model_name ?? record.label ?? record.displayName ?? record.name ?? record.title;
  const label = typeof labelRaw === "string" && labelRaw.trim().length > 0 ? labelRaw : undefined;
  return toModel(idRaw, label);
}

function collectModels(value: unknown): AdapterModel[] {
  if (Array.isArray(value)) {
    const out: AdapterModel[] = [];
    for (const item of value) {
      if (typeof item === "string") {
        if (item.trim()) out.push(toModel(item));
      } else if (item && typeof item === "object") {
        const model = extractFromObject(item as Record<string, unknown>);
        if (model) out.push(model);
      }
    }
    return out;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["models", "data", "items", "results"]) {
      if (Array.isArray(record[key])) return collectModels(record[key]);
    }
  }
  return [];
}

/** Parse plain-text `--list-models` output (Kiro's "id  Nx credits  desc" list) as a fallback. */
function parsePlainTextModels(stdout: string): AdapterModel[] {
  const out: AdapterModel[] = [];
  for (const raw of stdout.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/available models/i.test(line)) continue;
    // Kiro format: "* auto   1.00x credits   description" or "  claude-sonnet-4  1.30x credits  ..."
    const kiro = /^\*?\s*([A-Za-z0-9][\w.\-]*)\s+[\d.]+x\s+credits\b/i.exec(line);
    if (kiro?.[1]) {
      out.push(toModel(kiro[1]));
      continue;
    }
    // Generic bullet list fallback: "* model-id (default)"
    const bullet = /^[*\-•]\s*([A-Za-z0-9][\w.\-]*)(?:\s+\(default\))?\s*$/.exec(line);
    if (bullet?.[1]) out.push(toModel(bullet[1]));
  }
  return out;
}

function dedupe(models: AdapterModel[]): AdapterModel[] {
  const seen = new Set<string>();
  const out: AdapterModel[] = [];
  for (const model of models) {
    if (!model.id || seen.has(model.id)) continue;
    seen.add(model.id);
    out.push(model);
  }
  return out;
}

/** Parse the JSON (or plain-text) output of `kiro-cli chat --list-models`. */
export function parseKiroModelsOutput(stdout: string): AdapterModel[] {
  const trimmed = stdout.trim();
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const models = collectModels(parsed);
      if (models.length > 0) return dedupe(models);
    } catch {
      // fall through to plain-text parsing
    }
  }
  return dedupe(parsePlainTextModels(stdout));
}

type ProcRunner = typeof runChildProcess;

export interface DiscoverKiroModelsOptions {
  command?: string;
  env?: Record<string, string>;
  cwd?: string;
  timeoutSec?: number;
  run?: ProcRunner;
}

/** Run `kiro-cli chat --list-models --format json` and parse the result. */
export async function discoverKiroModels(opts: DiscoverKiroModelsOptions = {}): Promise<AdapterModel[]> {
  const command = opts.command ?? "kiro-cli";
  const cwd = opts.cwd ?? process.cwd();
  const run = opts.run ?? runChildProcess;
  // runChildProcess merges process.env and ensures PATH internally, so we only
  // pass the additions here as a plain Record<string, string>.
  const env: Record<string, string> = { ...(opts.env ?? {}), KIRO_LOG_NO_COLOR: "1" };
  const runId = `kiro-list-models-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const result = await run(runId, command, ["chat", "--list-models", "--format", "json"], {
    cwd,
    env,
    timeoutSec: Math.max(1, opts.timeoutSec ?? 30),
    graceSec: 5,
    onLog: async () => {},
  });

  if (result.timedOut || (result.exitCode ?? 1) !== 0) return [];
  return parseKiroModelsOutput(result.stdout);
}

/**
 * Cached model list for the Paperclip UI dropdown. Falls back to the static
 * `models` export when discovery yields nothing (e.g. CLI not authenticated).
 */
export async function listKiroModels(): Promise<AdapterModel[]> {
  const now = Date.now();
  if (cache && now - cache.at < MODELS_CACHE_TTL_MS) return cache.models;
  let discovered: AdapterModel[] = [];
  try {
    discovered = await discoverKiroModels();
  } catch {
    discovered = [];
  }
  const models = discovered.length > 0 ? discovered : staticModels;
  cache = { at: now, models };
  return models;
}
