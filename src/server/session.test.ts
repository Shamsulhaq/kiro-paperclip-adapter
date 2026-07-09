import { describe, expect, it } from "vitest";
import { sessionCodec } from "./session.js";

describe("sessionCodec", () => {
  it("round-trips a cwd-based session", () => {
    const serialized = sessionCodec.serialize({ cwd: "/work/repo", workspaceId: "ws1" });
    expect(serialized).toEqual({ cwd: "/work/repo", workspaceId: "ws1" });
    const deserialized = sessionCodec.deserialize(serialized);
    expect(deserialized).toEqual({ cwd: "/work/repo", workspaceId: "ws1" });
  });

  it("returns null when there is no cwd", () => {
    expect(sessionCodec.serialize({})).toBeNull();
    expect(sessionCodec.serialize(null)).toBeNull();
    expect(sessionCodec.deserialize({})).toBeNull();
    expect(sessionCodec.deserialize("nope")).toBeNull();
  });

  it("accepts alternate cwd keys", () => {
    expect(sessionCodec.deserialize({ workdir: "/x" })).toEqual({ cwd: "/x" });
    expect(sessionCodec.deserialize({ folder: "/y" })).toEqual({ cwd: "/y" });
  });

  it("derives a human-readable display id from the cwd leaf", () => {
    expect(sessionCodec.getDisplayId?.({ cwd: "/work/my-repo" })).toBe("kiro:my-repo");
    expect(sessionCodec.getDisplayId?.(null)).toBeNull();
  });
});
