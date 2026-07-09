import { describe, expect, it } from "vitest";
import { type, label, models, agentConfigurationDoc } from "./index.js";
import { createServerAdapter } from "./server/index.js";

describe("kiro_local metadata", () => {
  it("exposes the expected type and label", () => {
    expect(type).toBe("kiro_local");
    expect(label).toBe("Kiro (local)");
  });

  it("has a static models array (discovery is authoritative)", () => {
    expect(Array.isArray(models)).toBe(true);
  });

  it("documents the adapter", () => {
    expect(agentConfigurationDoc).toContain("kiro_local");
    expect(agentConfigurationDoc).toContain("--no-interactive");
  });

  it("createServerAdapter returns a module with the right shape", () => {
    const mod = createServerAdapter();
    expect(mod.type).toBe("kiro_local");
    expect(typeof mod.execute).toBe("function");
    expect(typeof mod.testEnvironment).toBe("function");
    expect(typeof mod.listModels).toBe("function");
    expect(mod.sessionCodec).toBeTruthy();
    expect(mod.supportsLocalAgentJwt).toBe(true);
    expect(mod.supportsInstructionsBundle).toBe(false);
    expect(mod.agentConfigurationDoc).toContain("kiro_local");
    const spec = mod.getRuntimeCommandSpec?.({});
    expect(spec?.command).toBe("kiro-cli");
    expect(spec?.installCommand).toContain("cli.kiro.dev/install");
  });

  it("does not offer self-install for a custom command path", () => {
    const mod = createServerAdapter();
    const spec = mod.getRuntimeCommandSpec?.({ command: "/opt/kiro/kiro-cli" });
    expect(spec?.command).toBe("/opt/kiro/kiro-cli");
    expect(spec?.installCommand).toBeNull();
  });
});
