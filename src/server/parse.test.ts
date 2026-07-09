import { describe, expect, it } from "vitest";
import { isKiroAuthRequired, isKiroNoSessionError, parseKiroOutput, stripAnsi } from "./parse.js";

describe("stripAnsi", () => {
  it("removes color escape codes", () => {
    expect(stripAnsi("\u001b[31mred\u001b[0m text")).toBe("red text");
  });
});

describe("parseKiroOutput", () => {
  it("returns the trimmed stdout as the summary and no error on success", () => {
    const parsed = parseKiroOutput("Here is the answer.\n", "");
    expect(parsed.summary).toBe("Here is the answer.");
    expect(parsed.errorMessage).toBeNull();
  });

  it("surfaces a stderr line as the error message", () => {
    const parsed = parseKiroOutput("partial output", "boom: something failed");
    expect(parsed.errorMessage).toBe("boom: something failed");
  });

  it("detects an error-looking stdout line when stderr is empty", () => {
    const parsed = parseKiroOutput("working...\nError: model unavailable", "");
    expect(parsed.errorMessage).toBe("Error: model unavailable");
  });
});

describe("isKiroNoSessionError", () => {
  it("matches common no-session phrasings", () => {
    expect(isKiroNoSessionError("No previous conversation found in this directory.", "")).toBe(true);
    expect(isKiroNoSessionError("", "error: session not found")).toBe(true);
    expect(isKiroNoSessionError("nothing to resume", "")).toBe(true);
  });
  it("does not match normal output", () => {
    expect(isKiroNoSessionError("Resumed session and completed the task.", "")).toBe(false);
  });
});

describe("isKiroAuthRequired", () => {
  it("detects unauthenticated output", () => {
    expect(isKiroAuthRequired("", "You are not logged in")).toBe(true);
    expect(isKiroAuthRequired("run kiro-cli login", "")).toBe(true);
    expect(isKiroAuthRequired("unauthorized", "")).toBe(true);
  });
  it("returns false for authenticated output", () => {
    expect(isKiroAuthRequired('{"authenticated":true}', "")).toBe(false);
  });
});
