const MAX_SUMMARY_CHARS = 20_000;

export interface ParsedKiroOutput {
  /** The assistant's response text (best-effort, ANSI-stripped, trimmed). */
  summary: string;
  /** A concise error message when the run appears to have failed, else null. */
  errorMessage: string | null;
}

/** Strip ANSI escape sequences that may remain even with KIRO_LOG_NO_COLOR. */
export function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001b\[[0-9;]*[A-Za-z]/g, "");
}

function firstNonEmptyLine(text: string): string {
  return (
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean) ?? ""
  );
}

const ERROR_LINE_RE = /^(?:error|fatal|panic)\b[:\s]/i;

function detectErrorMessage(stdout: string, stderr: string): string | null {
  const stderrLine = firstNonEmptyLine(stderr);
  if (stderrLine) return stderrLine;
  for (const raw of stdout.split(/\r?\n/)) {
    const line = raw.trim();
    if (ERROR_LINE_RE.test(line)) return line;
  }
  return null;
}

/**
 * Normalize Kiro's plain-text headless output into a summary + optional error.
 * Kiro headless mode prints the assistant response to stdout with no JSON, so
 * the "summary" is the cleaned stdout body.
 */
export function parseKiroOutput(stdout: string, stderr = ""): ParsedKiroOutput {
  const cleaned = stripAnsi(stdout).trim();
  const summary = cleaned.length > MAX_SUMMARY_CHARS ? cleaned.slice(cleaned.length - MAX_SUMMARY_CHARS) : cleaned;
  return {
    summary,
    errorMessage: detectErrorMessage(cleaned, stripAnsi(stderr)),
  };
}

const NO_SESSION_RE =
  /(?:no\s+previous\s+conversation|no\s+(?:saved\s+)?session|no\s+conversation\s+to\s+resume|could\s?n[o']?t\s+find\s+(?:a\s+)?session|session\s+not\s+found|nothing\s+to\s+resume)/i;

/**
 * Detect whether a `--resume` attempt failed because there was no prior session
 * in the current directory (so the caller can retry with a fresh session).
 */
export function isKiroNoSessionError(stdout: string, stderr: string): boolean {
  const haystack = `${stripAnsi(stdout)}\n${stripAnsi(stderr)}`;
  return NO_SESSION_RE.test(haystack);
}

const AUTH_REQUIRED_RE =
  /(?:not\s+logged\s+in|login\s+required|run\s+`?kiro(?:-cli)?\s+login`?|authentication\s+required|unauthorized|invalid\s+credentials|no\s+valid\s+credentials)/i;

/** Detect whether output indicates the CLI is unauthenticated. */
export function isKiroAuthRequired(stdout: string, stderr: string): boolean {
  const haystack = `${stripAnsi(stdout)}\n${stripAnsi(stderr)}`;
  return AUTH_REQUIRED_RE.test(haystack);
}
