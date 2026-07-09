import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readKiroConfig } from "./config.js";
import {
  buildKiroAgentConfig,
  resolveKiroAgentName,
  resolveKiroAgentsDir,
  sanitizeAgentName,
  writeKiroAgentConfig,
} from "./agent-config.js";

describe("sanitizeAgentName", () => {
  it("produces filesystem-safe lowercase names", () => {
    expect(sanitizeAgentName("Paperclip Agent #42")).toBe("paperclip-agent-42");
    expect(sanitizeAgentName("  ")).toBe("agent");
    expect(sanitizeAgentName("a/b\\c")).toBe("a-b-c");
  });
});

describe("resolveKiroAgentName", () => {
  it("derives paperclip-<agentId> by default", () => {
    expect(resolveKiroAgentName({ agentName: "" }, "AbC-123")).toBe("paperclip-abc-123");
  });
  it("honors an explicit agentName override", () => {
    expect(resolveKiroAgentName({ agentName: "My Bot" }, "x")).toBe("my-bot");
  });
});

describe("resolveKiroAgentsDir", () => {
  const prev = process.env.KIRO_HOME;
  afterEach(() => {
    if (prev === undefined) delete process.env.KIRO_HOME;
    else process.env.KIRO_HOME = prev;
  });

  it("uses the agentsDir override when provided", () => {
    expect(resolveKiroAgentsDir({ agentsDir: "/tmp/custom-agents" })).toBe(path.resolve("/tmp/custom-agents"));
  });
  it("uses $KIRO_HOME/agents when set", () => {
    process.env.KIRO_HOME = "/opt/kiro-home";
    expect(resolveKiroAgentsDir({ agentsDir: "" })).toBe(path.join("/opt/kiro-home", "agents"));
  });
  it("falls back to ~/.kiro/agents", () => {
    delete process.env.KIRO_HOME;
    expect(resolveKiroAgentsDir({ agentsDir: "" })).toBe(path.join(os.homedir(), ".kiro", "agents"));
  });
});

describe("buildKiroAgentConfig", () => {
  it("includes model, allowedTools and a file:// prompt when provided", () => {
    const cfg = buildKiroAgentConfig({
      name: "paperclip-x",
      model: "claude-sonnet-4",
      tools: ["*"],
      allowedTools: ["read"],
      instructionsFilePath: "/abs/AGENTS.md",
    });
    expect(cfg.name).toBe("paperclip-x");
    expect(cfg.model).toBe("claude-sonnet-4");
    expect(cfg.tools).toEqual(["*"]);
    expect(cfg.allowedTools).toEqual(["read"]);
    expect(cfg.prompt).toBe("file:///abs/AGENTS.md");
  });

  it("omits optional fields when unset", () => {
    const cfg = buildKiroAgentConfig({
      name: "paperclip-x",
      model: "",
      tools: [],
      allowedTools: [],
      instructionsFilePath: "",
    });
    expect(cfg.model).toBeUndefined();
    expect(cfg.allowedTools).toBeUndefined();
    expect(cfg.prompt).toBeUndefined();
    expect(cfg.tools).toEqual(["*"]);
  });
});

describe("writeKiroAgentConfig", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "kiro-agents-"));
  });
  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("writes a valid JSON agent config to the resolved directory", async () => {
    const config = readKiroConfig({ agentsDir: dir, model: "claude-sonnet-4" });
    const written = await writeKiroAgentConfig({ config, agentId: "agent-9" });
    expect(written.name).toBe("paperclip-agent-9");
    expect(written.path).toBe(path.join(dir, "paperclip-agent-9.json"));

    const raw = await fs.readFile(written.path, "utf8");
    const parsed = JSON.parse(raw);
    expect(parsed.name).toBe("paperclip-agent-9");
    expect(parsed.model).toBe("claude-sonnet-4");
    expect(parsed.tools).toEqual(["*"]);
  });

  it("is idempotent (regenerates/overwrites)", async () => {
    const config = readKiroConfig({ agentsDir: dir, model: "m1" });
    await writeKiroAgentConfig({ config, agentId: "agent-9" });
    const config2 = readKiroConfig({ agentsDir: dir, model: "m2" });
    const written = await writeKiroAgentConfig({ config: config2, agentId: "agent-9" });
    const parsed = JSON.parse(await fs.readFile(written.path, "utf8"));
    expect(parsed.model).toBe("m2");
  });
});
