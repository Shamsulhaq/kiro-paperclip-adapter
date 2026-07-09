import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AdapterEnvironmentTestContext } from "@paperclipai/adapter-utils";
import { testEnvironment } from "./test.js";

const STUB = `#!/usr/bin/env bash
case "$1" in
  --version) echo "kiro-cli 2.0.0"; exit 0;;
  whoami) echo '{"authenticated":true,"email":"dev@example.com"}'; exit 0;;
  chat)
    for a in "$@"; do
      if [ "$a" = "--list-models" ]; then echo '["claude-sonnet-4","claude-opus-4"]'; exit 0; fi
    done
    exit 0;;
esac
exit 0
`;

let tmp: string;
let stubPath: string;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "kiro-test-"));
  stubPath = path.join(tmp, "kiro-cli-stub.sh");
  await fs.writeFile(stubPath, STUB, "utf8");
  await fs.chmod(stubPath, 0o755);
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

function ctxWith(config: Record<string, unknown>): AdapterEnvironmentTestContext {
  return { companyId: "co-1", adapterType: "kiro_local", config };
}

describe("testEnvironment", () => {
  it("passes when the CLI is installed, authenticated, and lists the configured model", async () => {
    const result = await testEnvironment(ctxWith({ command: stubPath, model: "claude-sonnet-4" }));
    expect(result.adapterType).toBe("kiro_local");
    expect(result.status).toBe("pass");
    const codes = result.checks.map((c) => c.code);
    expect(codes).toContain("kiro_cli_detected");
    expect(codes).toContain("kiro_authenticated");
    expect(codes).toContain("kiro_models_discovered");
    expect(codes).toContain("kiro_model_configured");
  });

  it("warns when the configured model is not in the discovered list", async () => {
    const result = await testEnvironment(ctxWith({ command: stubPath, model: "gpt-does-not-exist" }));
    const modelCheck = result.checks.find((c) => c.code === "kiro_model_not_found");
    expect(modelCheck?.level).toBe("warn");
    expect(result.status).toBe("warn");
  });

  it("fails when the CLI cannot be found", async () => {
    const result = await testEnvironment(ctxWith({ command: "definitely-not-a-real-kiro-binary-xyz" }));
    expect(result.status).toBe("fail");
    expect(result.checks.some((c) => c.level === "error")).toBe(true);
  });
});
