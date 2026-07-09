import { describe, expect, it } from "vitest";
import { createStdoutParser, parseStdoutLine } from "./ui-parser.js";

const TS = "2026-01-01T00:00:00.000Z";

describe("parseStdoutLine", () => {
  it("treats normal lines as assistant deltas", () => {
    expect(parseStdoutLine("Here is the plan.", TS)).toEqual([
      { kind: "assistant", ts: TS, text: "Here is the plan.", delta: true },
    ]);
  });

  it("maps [paperclip] lines to system entries (prefix stripped)", () => {
    expect(parseStdoutLine("[paperclip] Starting a fresh session.", TS)).toEqual([
      { kind: "system", ts: TS, text: "Starting a fresh session." },
    ]);
  });

  it("maps error-looking lines to stderr", () => {
    expect(parseStdoutLine("Error: model unavailable", TS)).toEqual([
      { kind: "stderr", ts: TS, text: "Error: model unavailable" },
    ]);
  });

  it("maps bracketed status lines to system", () => {
    expect(parseStdoutLine("[info] connecting to MCP", TS)).toEqual([
      { kind: "system", ts: TS, text: "[info] connecting to MCP" },
    ]);
  });

  it("returns [] for blank lines", () => {
    expect(parseStdoutLine("   ", TS)).toEqual([]);
  });

  it("never throws on non-string input", () => {
    // @ts-expect-error intentional bad input
    expect(parseStdoutLine(undefined, TS)).toEqual([]);
  });
});

describe("createStdoutParser", () => {
  it("delegates to the stateless parser and supports reset", () => {
    const parser = createStdoutParser();
    expect(parser.parseLine("hello", TS)).toEqual([
      { kind: "assistant", ts: TS, text: "hello", delta: true },
    ]);
    expect(() => parser.reset()).not.toThrow();
  });
});
