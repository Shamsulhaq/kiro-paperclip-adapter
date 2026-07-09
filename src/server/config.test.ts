import { describe, expect, it } from "vitest";
import { readKiroConfig } from "./config.js";

describe("readKiroConfig", () => {
  it("applies sensible defaults for an empty config", () => {
    const config = readKiroConfig({});
    expect(config.command).toBe("kiro-cli");
    expect(config.model).toBe("");
    expect(config.effort).toBe("");
    expect(config.trustAllTools).toBe(true);
    expect(config.trustTools).toEqual([]);
    expect(config.tools).toEqual(["*"]);
    expect(config.wrap).toBe("never");
    expect(config.timeoutSec).toBe(0);
    expect(config.graceSec).toBe(20);
  });

  it("coerces and trims scalar fields", () => {
    const config = readKiroConfig({
      command: "  kiro-cli  ",
      model: "  claude-sonnet-4 ",
      timeoutSec: 120,
      graceSec: 10,
    });
    expect(config.command).toBe("kiro-cli");
    expect(config.model).toBe("claude-sonnet-4");
    expect(config.timeoutSec).toBe(120);
    expect(config.graceSec).toBe(10);
  });

  it("validates effort against the allowed set", () => {
    expect(readKiroConfig({ effort: "HIGH" }).effort).toBe("high");
    expect(readKiroConfig({ effort: "ludicrous" }).effort).toBe("");
    expect(readKiroConfig({ effort: 5 }).effort).toBe("");
  });

  it("normalizes wrap and rejects unknown modes", () => {
    expect(readKiroConfig({ wrap: "auto" }).wrap).toBe("auto");
    expect(readKiroConfig({ wrap: "sideways" }).wrap).toBe("never");
    expect(readKiroConfig({ wrap: "" }).wrap).toBe("");
  });

  it("reads trustTools from an array or a delimited string", () => {
    expect(readKiroConfig({ trustTools: ["read", " write "] }).trustTools).toEqual(["read", "write"]);
    expect(readKiroConfig({ trustTools: "read, write shell" }).trustTools).toEqual(["read", "write", "shell"]);
  });

  it("defaults tools to ['*'] but honors an explicit allow-list", () => {
    expect(readKiroConfig({ tools: ["read", "write"] }).tools).toEqual(["read", "write"]);
    expect(readKiroConfig({ tools: [] }).tools).toEqual(["*"]);
  });

  it("reads a string env map and coerces primitives", () => {
    const config = readKiroConfig({ env: { KIRO_API_KEY: "abc", N: 3, B: true, obj: {} } });
    expect(config.env).toEqual({ KIRO_API_KEY: "abc", N: "3", B: "true" });
  });

  it("clamps negative numbers to zero", () => {
    const config = readKiroConfig({ timeoutSec: -5, graceSec: -1 });
    expect(config.timeoutSec).toBe(0);
    expect(config.graceSec).toBe(0);
  });
});
