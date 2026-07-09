import type {
  AdapterEnvironmentCheck,
  AdapterEnvironmentTestContext,
  AdapterEnvironmentTestResult,
} from "@paperclipai/adapter-utils";
import { runChildProcess } from "@paperclipai/adapter-utils/server-utils";
import { readKiroConfig } from "./config.js";
import { isKiroAuthRequired, parseKiroOutput } from "./parse.js";
import { parseKiroModelsOutput } from "./models.js";

function summarizeStatus(checks: AdapterEnvironmentCheck[]): AdapterEnvironmentTestResult["status"] {
  if (checks.some((check) => check.level === "error")) return "fail";
  if (checks.some((check) => check.level === "warn")) return "warn";
  return "pass";
}

function firstNonEmptyLine(text: string): string {
  return (
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean) ?? ""
  );
}

function summarizeDetail(stdout: string, stderr: string): string | null {
  const raw = firstNonEmptyLine(stderr) || firstNonEmptyLine(stdout);
  if (!raw) return null;
  const clean = raw.replace(/\s+/g, " ").trim();
  return clean.length > 240 ? `${clean.slice(0, 237)}...` : clean;
}

export async function testEnvironment(
  ctx: AdapterEnvironmentTestContext,
): Promise<AdapterEnvironmentTestResult> {
  const checks: AdapterEnvironmentCheck[] = [];
  const config = readKiroConfig(ctx.config);
  const command = config.command;
  const cwd = config.cwd || process.cwd();

  // runChildProcess merges process.env and ensures PATH internally; pass only
  // the additions here as a plain Record<string, string>.
  const env: Record<string, string> = {
    ...config.env,
    KIRO_LOG_NO_COLOR: "1",
  };
  const runId = `kiro-envtest-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const runProbe = (args: string[], timeoutSec = 30) =>
    runChildProcess(runId, command, args, {
      cwd,
      env,
      timeoutSec,
      graceSec: 5,
      onLog: async () => {},
    });

  // --- 1. CLI present / version ---------------------------------------------
  let cliAvailable = false;
  try {
    const version = await runProbe(["--version"], 15);
    if (!version.timedOut && (version.exitCode ?? 1) === 0) {
      cliAvailable = true;
      checks.push({
        code: "kiro_cli_detected",
        level: "info",
        message: `Kiro CLI detected: ${firstNonEmptyLine(version.stdout) || command}`,
      });
    } else {
      checks.push({
        code: "kiro_cli_version_failed",
        level: "error",
        message: `\`${command} --version\` failed.`,
        detail: summarizeDetail(version.stdout, version.stderr),
        hint: "Install the Kiro CLI: curl -fsSL https://cli.kiro.dev/install | bash",
      });
    }
  } catch (err) {
    checks.push({
      code: "kiro_cli_not_found",
      level: "error",
      message: err instanceof Error ? err.message : `Command not found: ${command}`,
      detail: command,
      hint: "Install the Kiro CLI and ensure `kiro-cli` is on PATH.",
    });
  }

  const usingApiKey = typeof config.env.KIRO_API_KEY === "string" && config.env.KIRO_API_KEY.trim().length > 0;
  if (usingApiKey) {
    checks.push({
      code: "kiro_api_key_configured",
      level: "info",
      message: "KIRO_API_KEY is configured; headless API-key authentication will be used.",
    });
  }

  // --- 2. Authentication (whoami) -------------------------------------------
  if (cliAvailable) {
    const whoami = await runProbe(["whoami", "--format", "json"], 20);
    const combined = `${whoami.stdout}\n${whoami.stderr}`;
    if (whoami.timedOut) {
      checks.push({
        code: "kiro_auth_probe_timed_out",
        level: "warn",
        message: "`kiro-cli whoami` timed out.",
        hint: "Retry, or run `kiro-cli whoami` manually on the host.",
      });
    } else if ((whoami.exitCode ?? 1) === 0 && !isKiroAuthRequired(whoami.stdout, whoami.stderr)) {
      checks.push({
        code: "kiro_authenticated",
        level: "info",
        message: "Kiro CLI is authenticated.",
        detail: summarizeDetail(whoami.stdout, ""),
      });
    } else {
      checks.push({
        code: "kiro_auth_required",
        level: usingApiKey ? "warn" : "error",
        message: "Kiro CLI is not authenticated.",
        detail: summarizeDetail(whoami.stdout, whoami.stderr),
        hint: usingApiKey
          ? "Verify the KIRO_API_KEY value is valid."
          : "Run `kiro-cli login` on the host that runs Paperclip, then retry.",
      });
    }
  }

  // --- 3. Model availability -------------------------------------------------
  if (cliAvailable) {
    const list = await runProbe(["chat", "--list-models", "--format", "json"], 30);
    if (!list.timedOut && (list.exitCode ?? 1) === 0) {
      const discovered = parseKiroModelsOutput(list.stdout);
      if (discovered.length > 0) {
        checks.push({
          code: "kiro_models_discovered",
          level: "info",
          message: `Discovered ${discovered.length} Kiro model(s).`,
        });
        if (config.model) {
          const found = discovered.some((model) => model.id === config.model);
          checks.push({
            code: found ? "kiro_model_configured" : "kiro_model_not_found",
            level: found ? "info" : "warn",
            message: found
              ? `Configured model: ${config.model}`
              : `Configured model "${config.model}" not found in available models.`,
            hint: found ? undefined : "Run `kiro-cli chat --list-models` and choose an available model id.",
          });
        }
      } else {
        checks.push({
          code: "kiro_models_empty",
          level: "warn",
          message: "`kiro-cli chat --list-models` returned no models.",
          hint: "Verify the account has model access; the agent will use Kiro's default model.",
        });
      }
    } else if (!list.timedOut) {
      const parsed = parseKiroOutput(list.stdout, list.stderr);
      checks.push({
        code: "kiro_models_probe_failed",
        level: "warn",
        message: "Could not list Kiro models.",
        detail: parsed.errorMessage ?? summarizeDetail(list.stdout, list.stderr),
      });
    }
  }

  return {
    adapterType: ctx.adapterType,
    status: summarizeStatus(checks),
    checks,
    testedAt: new Date().toISOString(),
  };
}
