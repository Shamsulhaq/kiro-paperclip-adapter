import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AdapterExecutionContext } from "@paperclipai/adapter-utils";
import { execute } from "./execute.js";

const STUB = `#!/usr/bin/env bash
resume=0
for a in "$@"; do [ "$a" = "--resume" ] && resume=1; done
if [ "$resume" = "1" ] && [ -n "$KIRO_TEST_NO_SESSION" ]; then
  echo "No previous conversation found in this directory." 1>&2
  exit 1
fi
echo "Kiro response: task complete"
exit 0
`;

let tmp: string;
let workdir: string;
let agentsDir: string;
let stubPath: string;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "kiro-exec-"));
  workdir = path.join(tmp, "work");
  agentsDir = path.join(tmp, "agents");
  await fs.mkdir(workdir, { recursive: true });
  stubPath = path.join(tmp, "kiro-cli-stub.sh");
  await fs.writeFile(stubPath, STUB, "utf8");
  await fs.chmod(stubPath, 0o755);
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

function makeCtx(overrides: {
  config?: Record<string, unknown>;
  sessionParams?: Record<string, unknown> | null;
  logs?: string[];
}): AdapterExecutionContext {
  const logs = overrides.logs ?? [];
  return {
    runId: "run-1",
    agent: {
      id: "agent-1",
      companyId: "co-1",
      name: "Kiro",
      adapterType: "kiro_local",
      adapterConfig: {},
    },
    runtime: {
      sessionId: null,
      sessionParams: overrides.sessionParams ?? null,
      sessionDisplayId: null,
      taskKey: null,
    },
    config: {
      command: stubPath,
      agentsDir,
      model: "claude-sonnet-4",
      ...overrides.config,
    },
    context: { paperclipWorkspace: { cwd: workdir } },
    onLog: async (_stream, chunk) => {
      logs.push(chunk);
    },
  };
}

describe("execute", () => {
  it("runs a fresh session, parses output, writes the agent config, and stores the cwd session", async () => {
    const ctx = makeCtx({});
    const result = await execute(ctx);

    expect(result.exitCode).toBe(0);
    expect(result.timedOut).toBe(false);
    expect(result.errorMessage).toBeNull();
    expect(result.summary).toContain("task complete");
    expect(result.provider).toBe("kiro");
    expect(result.model).toBe("claude-sonnet-4");
    expect(result.sessionParams).toEqual({ cwd: workdir });
    expect(result.clearSession).toBe(false);

    // Agent config was generated for --agent resolution.
    const cfgPath = path.join(agentsDir, "paperclip-agent-1.json");
    const parsed = JSON.parse(await fs.readFile(cfgPath, "utf8"));
    expect(parsed.model).toBe("claude-sonnet-4");
    expect(parsed.tools).toEqual(["*"]);
  });

  it("retries with a fresh session when --resume finds no prior session", async () => {
    const logs: string[] = [];
    const ctx = makeCtx({
      // matching cwd → adapter will attempt --resume first
      sessionParams: { cwd: workdir },
      config: { env: { KIRO_TEST_NO_SESSION: "1" } },
      logs,
    });
    const result = await execute(ctx);

    expect(result.exitCode).toBe(0);
    expect(result.clearSession).toBe(true);
    expect(result.summary).toContain("task complete");
    expect(logs.join("")).toContain("no resumable session");
  });

  it("reports failure with an error message on non-zero exit", async () => {
    const failStub = path.join(tmp, "fail.sh");
    await fs.writeFile(failStub, "#!/usr/bin/env bash\necho 'error: boom' 1>&2\nexit 2\n", "utf8");
    await fs.chmod(failStub, 0o755);
    const ctx = makeCtx({ config: { command: failStub } });
    const result = await execute(ctx);

    expect(result.exitCode).toBe(2);
    expect(result.errorMessage).toContain("boom");
    expect(result.sessionParams).toBeNull();
  });
});
