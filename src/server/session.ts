import type { AdapterSessionCodec } from "@paperclipai/adapter-utils";

function readNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Kiro sessions are auto-saved per working directory (no session id is exposed
 * by headless mode), so the codec tracks the `cwd` that owns the session. On
 * the next wake the adapter resumes with `--resume` only when the stored cwd
 * matches the current execution workspace cwd.
 */
export const sessionCodec: AdapterSessionCodec = {
  deserialize(raw: unknown) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
    const record = raw as Record<string, unknown>;
    const cwd =
      readNonEmptyString(record.cwd) ??
      readNonEmptyString(record.workdir) ??
      readNonEmptyString(record.folder);
    if (!cwd) return null;
    const workspaceId = readNonEmptyString(record.workspaceId) ?? readNonEmptyString(record.workspace_id);
    return {
      cwd,
      ...(workspaceId ? { workspaceId } : {}),
    };
  },
  serialize(params: Record<string, unknown> | null) {
    if (!params) return null;
    const cwd =
      readNonEmptyString(params.cwd) ??
      readNonEmptyString(params.workdir) ??
      readNonEmptyString(params.folder);
    if (!cwd) return null;
    const workspaceId = readNonEmptyString(params.workspaceId) ?? readNonEmptyString(params.workspace_id);
    return {
      cwd,
      ...(workspaceId ? { workspaceId } : {}),
    };
  },
  getDisplayId(params: Record<string, unknown> | null) {
    if (!params) return null;
    const cwd =
      readNonEmptyString(params.cwd) ??
      readNonEmptyString(params.workdir) ??
      readNonEmptyString(params.folder);
    if (!cwd) return null;
    // Human-readable label: last path segment of the session's working dir.
    const segments = cwd.split(/[/\\]/).filter(Boolean);
    const leaf = segments[segments.length - 1] ?? cwd;
    return `kiro:${leaf}`;
  },
};
