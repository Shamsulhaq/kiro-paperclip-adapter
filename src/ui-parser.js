// Self-contained UI parser for the kiro_local adapter.
//
// CONTRACT (see docs/adapters/adapter-ui-parser.md):
//   - Zero runtime imports. Authored as plain JS so the file the browser
//     sandbox evaluates has no import/require and no build step.
//   - No DOM/Node APIs, no side effects, deterministic, never throws.
//   - Kiro headless output is plain text (no JSON stream), so this parser is
//     line-based: Paperclip status lines become `system`, error-looking lines
//     become `stderr`, and everything else is the assistant's response.

const PAPERCLIP_LINE = /^\[paperclip\]\s?/;
const STATUS_LINE = /^[[(](?:info|warn|warning|debug|trace|tool|mcp|session|agent)\b/i;
const ERROR_LINE = /^(?:error|fatal|panic|failed)\b[:\s]/i;

function parseLine(line, ts) {
  if (typeof line !== "string") return [];
  const trimmed = line.replace(/\s+$/, "");
  if (trimmed.trim().length === 0) return [];

  if (PAPERCLIP_LINE.test(trimmed)) {
    return [{ kind: "system", ts, text: trimmed.replace(PAPERCLIP_LINE, "") }];
  }
  if (ERROR_LINE.test(trimmed.trim())) {
    return [{ kind: "stderr", ts, text: trimmed }];
  }
  if (STATUS_LINE.test(trimmed.trim())) {
    return [{ kind: "system", ts, text: trimmed }];
  }
  return [{ kind: "assistant", ts, text: trimmed, delta: true }];
}

/** Stateless per-line parser. */
export function parseStdoutLine(line, ts) {
  try {
    return parseLine(line, ts);
  } catch {
    return [{ kind: "stdout", ts, text: typeof line === "string" ? line : "" }];
  }
}

/** Stateful factory (preferred by the host when present). */
export function createStdoutParser() {
  return {
    parseLine(line, ts) {
      return parseStdoutLine(line, ts);
    },
    reset() {
      // Stateless — nothing to reset.
    },
  };
}
