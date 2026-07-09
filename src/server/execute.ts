import path from "node:path";
import type { AdapterExecutionContext, AdapterExecutionResult } from "@paperclipai/adapter-utils";
import {
  DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE,
  buildPaperclipEnv,
  ensureAbsoluteDirectory,
  joinPromptSections,
  parseObject,
  readPaperclipIssueWorkModeFromContext,
  renderPaperclipWakePrompt,
  renderTemplate,
  runChildProcess,
  stringifyPaperclipWakePayload,
} from "@paperclipai/adapter-utils/server-utils";
import { readKiroConfig } from "./config.js";
import { writeKiroAgentConfig } from "./agent-config.js";
import { buildKiroArgs, buildKiroEnv } from "./args.js";
import { isKiroNoSessionError, parseKiroOutput } from "./parse.js";

const FALLBACK_PROMPT = "Continue your work.";

function resolveCwd(context: Record<string, unknown>, configuredCwd: string): string {
  const workspace = parseObject(context.paperclipWorkspace);
  const workspaceCwd = typeof workspace.cwd === "string" ? workspace.cwd.trim() : "";
  return workspaceCwd || configuredCwd || process.cwd();
}

export async function execute(ctx: AdapterExecutionContext): Promise<AdapterExecutionResult> {
  const { runId, agent, runtime, context, onLog, onMeta, onSpawn, authToken } = ctx;
  const config = readKiroConfig(config_or(ctx.config));

  const cwd = resolveCwd(context, config.cwd);
  await ensureAbsoluteDirectory(cwd, { createIfMissing: true });

  // --- Environment -----------------------------------------------------------
  const baseEnv: Record<string, string> = { ...buildPaperclipEnv(agent) };
  baseEnv.PAPERCLIP_RUN_ID = runId;

  const wakeTaskId =
    firstNonEmpty(context.taskId, context.issueId) ?? null;
  const wakeReason = firstNonEmpty(context.wakeReason);
  const issueWorkMode = readPaperclipIssueWorkModeFromContext(context);
  const wakePayloadJson = stringifyPaperclipWakePayload(context.paperclipWake);
  if (wakeTaskId) baseEnv.PAPERCLIP_TASK_ID = wakeTaskId;
  if (wakeReason) baseEnv.PAPERCLIP_WAKE_REASON = wakeReason;
  if (issueWorkMode) baseEnv.PAPERCLIP_ISSUE_WORK_MODE = issueWorkMode;
  if (wakePayloadJson) baseEnv.PAPERCLIP_WAKE_PAYLOAD_JSON = wakePayloadJson;

  const hasExplicitApiKey =
    typeof config.env.PAPERCLIP_API_KEY === "string" && config.env.PAPERCLIP_API_KEY.trim().length > 0;
  if (!hasExplicitApiKey && authToken) baseEnv.PAPERCLIP_API_KEY = authToken;

  const env = buildKiroEnv(baseEnv, config);

  // --- Kiro custom-agent config (carries the model + tool policy) ------------
  const writtenAgent = await writeKiroAgentConfig({ config, agentId: agent.id });

  // --- Session resume (per working directory) --------------------------------
  const sessionParams = parseObject(runtime.sessionParams);
  const savedCwd = typeof sessionParams.cwd === "string" ? sessionParams.cwd.trim() : "";
  const canResume = savedCwd.length > 0 && path.resolve(savedCwd) === path.resolve(cwd);
  if (savedCwd && !canResume) {
    await onLog(
      "stdout",
      `[paperclip] Kiro session saved for cwd "${savedCwd}" will not be resumed in "${cwd}". Starting a fresh session.\n`,
    );
  }

  // --- Prompt ----------------------------------------------------------------
  const templateData = {
    agentId: agent.id,
    companyId: agent.companyId,
    runId,
    company: { id: agent.companyId },
    agent,
    run: { id: runId, source: "on_demand" },
    context,
  };
  const wakePrompt = renderPaperclipWakePrompt(context.paperclipWake, { resumedSession: canResume });
  const promptTemplate = config.promptTemplate || DEFAULT_PAPERCLIP_AGENT_PROMPT_TEMPLATE;
  const renderedPrompt = canResume && wakePrompt.length > 0 ? "" : renderTemplate(promptTemplate, templateData);
  const sessionHandoffNote =
    typeof context.paperclipSessionHandoffMarkdown === "string"
      ? context.paperclipSessionHandoffMarkdown.trim()
      : "";
  const prompt = joinPromptSections([wakePrompt, sessionHandoffNote, renderedPrompt]) || FALLBACK_PROMPT;

  const runAttempt = async (resume: boolean) => {
    const args = buildKiroArgs({ config, agentName: writtenAgent.name, prompt, resume });
    if (onMeta) {
      await onMeta({
        adapterType: "kiro_local",
        command: config.command,
        cwd,
        commandArgs: args.map((value, index) =>
          index === args.length - 1 ? `<prompt ${prompt.length} chars>` : value,
        ),
        commandNotes: [
          `Kiro custom-agent config written to ${writtenAgent.path}.`,
          config.model
            ? `Model "${config.model}" applied via the agent config (chat has no --model flag).`
            : "No model configured; Kiro uses its default model.",
          resume ? "Resuming the most recent session in this directory via --resume." : "Starting a fresh session.",
          "Headless output is plain text; token usage and cost are not reported.",
        ],
        env,
        prompt,
        promptMetrics: { promptChars: prompt.length, wakePromptChars: wakePrompt.length },
        context,
      });
    }
    const proc = await runChildProcess(runId, config.command, args, {
      cwd,
      env,
      timeoutSec: config.timeoutSec,
      graceSec: config.graceSec,
      onSpawn,
      onLog,
    });
    return proc;
  };

  const toResult = (
    proc: Awaited<ReturnType<typeof runAttempt>>,
    clearSession: boolean,
  ): AdapterExecutionResult => {
    if (proc.timedOut) {
      return {
        exitCode: proc.exitCode,
        signal: proc.signal,
        timedOut: true,
        errorMessage: `Timed out after ${config.timeoutSec}s`,
        model: config.model || null,
        provider: "kiro",
        clearSession,
      };
    }
    const parsed = parseKiroOutput(proc.stdout, proc.stderr);
    const failed = (proc.exitCode ?? 0) !== 0;
    const errorMessage = failed
      ? parsed.errorMessage || `kiro-cli exited with code ${proc.exitCode ?? -1}`
      : null;
    return {
      exitCode: proc.exitCode,
      signal: proc.signal,
      timedOut: false,
      errorMessage,
      // Kiro headless output carries no token/cost data.
      model: config.model || null,
      provider: "kiro",
      biller: "kiro",
      billingType: "subscription",
      costUsd: null,
      sessionParams: failed ? null : { cwd },
      sessionDisplayId: failed ? null : `kiro:${leafOf(cwd)}`,
      summary: parsed.summary,
      clearSession,
    };
  };

  const initial = await runAttempt(canResume);
  if (
    canResume &&
    !initial.timedOut &&
    (initial.exitCode ?? 0) !== 0 &&
    isKiroNoSessionError(initial.stdout, initial.stderr)
  ) {
    await onLog(
      "stdout",
      `[paperclip] Kiro had no resumable session in "${cwd}"; retrying with a fresh session.\n`,
    );
    const retry = await runAttempt(false);
    return toResult(retry, true);
  }

  return toResult(initial, false);
}

// --- small helpers -----------------------------------------------------------

function config_or(value: unknown): unknown {
  return value ?? {};
}

function firstNonEmpty(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim().length > 0) return value.trim();
  }
  return null;
}

function leafOf(cwd: string): string {
  const segments = cwd.split(/[/\\]/).filter(Boolean);
  return segments[segments.length - 1] ?? cwd;
}
