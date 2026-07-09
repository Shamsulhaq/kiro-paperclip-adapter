import { describe, expect, it } from "vitest";
import { discoverKiroModels, parseKiroModelsOutput } from "./models.js";

function fakeProc(stdout: string, exitCode = 0) {
  return {
    exitCode,
    signal: null,
    timedOut: false,
    stdout,
    stderr: "",
    pid: 1234,
    startedAt: new Date().toISOString(),
  };
}

describe("parseKiroModelsOutput", () => {
  it("parses a JSON array of strings", () => {
    const models = parseKiroModelsOutput('["claude-sonnet-4","claude-opus-4"]');
    expect(models).toEqual([
      { id: "claude-sonnet-4", label: "claude-sonnet-4" },
      { id: "claude-opus-4", label: "claude-opus-4" },
    ]);
  });

  it("parses a JSON array of objects with id/label", () => {
    const models = parseKiroModelsOutput(
      JSON.stringify([{ id: "m1", displayName: "Model One" }, { modelId: "m2" }]),
    );
    expect(models).toEqual([
      { id: "m1", label: "Model One" },
      { id: "m2", label: "m2" },
    ]);
  });

  it("parses a wrapped { models: [...] } object", () => {
    const models = parseKiroModelsOutput(JSON.stringify({ models: ["a", "b"] }));
    expect(models.map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("falls back to plain-text bullet parsing", () => {
    const models = parseKiroModelsOutput("Available models:\n* claude-sonnet-4 (default)\n- claude-opus-4\n");
    expect(models.map((m) => m.id)).toEqual(["claude-sonnet-4", "claude-opus-4"]);
  });

  it("dedupes repeated ids", () => {
    const models = parseKiroModelsOutput('["a","a","b"]');
    expect(models.map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("parses the real kiro-cli --format json shape (snake_case model_id/model_name)", () => {
    const real = JSON.stringify({
      models: [
        { model_name: "auto", model_id: "auto", description: "Models chosen by task", rate_multiplier: 1.0 },
        { model_name: "claude-sonnet-4.5", model_id: "claude-sonnet-4.5", description: "Claude Sonnet 4.5" },
        { model_name: "claude-opus-4.8", model_id: "claude-opus-4.8", description: "Claude Opus 4.8" },
      ],
      default_model: "auto",
    });
    const models = parseKiroModelsOutput(real);
    expect(models).toEqual([
      { id: "auto", label: "auto" },
      { id: "claude-sonnet-4.5", label: "claude-sonnet-4.5" },
      { id: "claude-opus-4.8", label: "claude-opus-4.8" },
    ]);
  });

  it("parses the real kiro-cli plain-text table as a fallback", () => {
    const plain = [
      "Available models (* = default):",
      "",
      "* auto                 1.00x credits      Models chosen by task for optimal usage",
      "  claude-sonnet-4.5    1.30x credits      Claude Sonnet 4.5 model",
      "  claude-haiku-4.5     0.40x credits      The latest Claude Haiku model",
    ].join("\n");
    const models = parseKiroModelsOutput(plain);
    expect(models.map((m) => m.id)).toEqual(["auto", "claude-sonnet-4.5", "claude-haiku-4.5"]);
  });
});

describe("discoverKiroModels", () => {
  it("returns parsed models from the injected runner", async () => {
    const models = await discoverKiroModels({
      run: async () => fakeProc('["claude-sonnet-4"]'),
    });
    expect(models).toEqual([{ id: "claude-sonnet-4", label: "claude-sonnet-4" }]);
  });

  it("returns [] on non-zero exit", async () => {
    const models = await discoverKiroModels({
      run: async () => fakeProc("not authenticated", 1),
    });
    expect(models).toEqual([]);
  });
});
