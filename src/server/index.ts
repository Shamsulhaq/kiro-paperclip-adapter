import type { AdapterRuntimeCommandSpec, ServerAdapterModule } from "@paperclipai/adapter-utils";
import { agentConfigurationDoc, label, models, type } from "../index.js";
import { execute } from "./execute.js";
import { testEnvironment } from "./test.js";
import { sessionCodec } from "./session.js";
import { listKiroModels } from "./models.js";

function readCommand(config: Record<string, unknown>): string {
  const value = typeof config.command === "string" ? config.command.trim() : "";
  return value.length > 0 ? value : "kiro-cli";
}

function hasPathSeparator(command: string): boolean {
  return command.includes("/") || command.includes("\\");
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'"'"'`)}'`;
}

/**
 * Describe how to launch/provision the Kiro CLI in a fresh remote runtime.
 * Only offers a self-install line for the default, PATH-resolved command.
 */
function getRuntimeCommandSpec(config: Record<string, unknown>): AdapterRuntimeCommandSpec {
  const command = readCommand(config);
  const canSelfInstall = command === "kiro-cli" && !hasPathSeparator(command);
  return {
    command,
    detectCommand: command,
    installCommand: canSelfInstall
      ? `if ! command -v ${shellQuote(command)} >/dev/null 2>&1; then curl -fsSL https://cli.kiro.dev/install | bash; fi`
      : null,
  };
}

/**
 * External plugin factory. The Paperclip plugin-loader calls this to obtain the
 * server adapter module for `kiro_local`.
 */
export function createServerAdapter(): ServerAdapterModule {
  return {
    type,
    execute,
    testEnvironment,
    sessionCodec,
    models,
    listModels: listKiroModels,
    agentConfigurationDoc,

    // Capability flags (standard scope):
    supportsLocalAgentJwt: true,
    supportsInstructionsBundle: false,
    requiresMaterializedRuntimeSkills: false,

    getRuntimeCommandSpec,
  };
}

export { execute } from "./execute.js";
export { testEnvironment } from "./test.js";
export { sessionCodec } from "./session.js";
export { listKiroModels, discoverKiroModels, parseKiroModelsOutput } from "./models.js";

// `label` is re-exported so tooling that inspects the module can surface a
// friendly name even though the ServerAdapterModule contract does not carry it.
export { label };
