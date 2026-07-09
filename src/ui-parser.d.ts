import type { TranscriptEntry } from "@paperclipai/adapter-utils";

export declare function parseStdoutLine(line: string, ts: string): TranscriptEntry[];

export declare function createStdoutParser(): {
  parseLine(line: string, ts: string): TranscriptEntry[];
  reset(): void;
};
