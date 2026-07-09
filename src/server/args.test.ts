import { describe, expect, it } from "vitest";
import { readKiroConfig } from "./config.js";
import { buildKiroArgs, buildKiroEnv } from "./args.js";

describe("buildKiroArgs", () => {
  it("builds a fresh headless invocation with trust-all-tools", () => {
    const config = readKiroConfig({ model: "claude-sonnet-4", effort: "high" });
    const args = buildKiroArgs({ config, agentName: "paperclip-x", prompt: "do it", resume: false });
    expect(args).toEqual([
      "chat",
      "--no-interactive",
      "--agent",
      "paperclip-x",
      "--trust-all-tools",
      "--effort",
      "high",
      "--wrap",
      "never",
      "do it",
    ]);
  });

  it("appends --resume when resuming", () => {
    const config = readKiroConfig({});
    const args = buildKiroArgs({ config, agentName: "a", prompt: "p", resume: true });
    expect(args).toContain("--resume");
    // prompt is always last
    expect(args[args.length - 1]).toBe("p");
  });

  it("uses --trust-tools=<cats> when trustAllTools is false", () => {
    const config = readKiroConfig({ trustAllTools: false, trustTools: ["read", "write", "shell"] });
    const args = buildKiroArgs({ config, agentName: "a", prompt: "p", resume: false });
    expect(args).toContain("--trust-tools=read,write,shell");
    expect(args).not.toContain("--trust-all-tools");
  });

  it("includes --require-mcp-startup and extraArgs before the prompt", () => {
    const config = readKiroConfig({ requireMcpStartup: true, extraArgs: ["--foo", "bar"], wrap: "" });
    const args = buildKiroArgs({ config, agentName: "a", prompt: "PROMPT", resume: false });
    expect(args).toContain("--require-mcp-startup");
    const fooIdx = args.indexOf("--foo");
    expect(fooIdx).toBeGreaterThan(-1);
    expect(args[fooIdx + 1]).toBe("bar");
    expect(args[args.length - 1]).toBe("PROMPT");
    expect(args).not.toContain("--wrap");
  });
});

describe("buildKiroEnv", () => {
  it("sets KIRO_LOG_NO_COLOR and layers config env", () => {
    const config = readKiroConfig({ env: { KIRO_API_KEY: "secret" } });
    const env = buildKiroEnv({ PAPERCLIP_AGENT_ID: "a" }, config);
    expect(env.KIRO_LOG_NO_COLOR).toBe("1");
    expect(env.PAPERCLIP_AGENT_ID).toBe("a");
    expect(env.KIRO_API_KEY).toBe("secret");
  });
});
