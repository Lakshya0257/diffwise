export type BlockKind = "heading" | "text" | "list" | "table" | "code" | "quote";

export interface Block {
  key: string;
  kind: BlockKind;
  heading: string | null;
  text: string;
  hash: string;
}

export interface ModifiedBlock {
  before: Block;
  after: Block;
}

export interface BlockDiff {
  added: Block[];
  removed: Block[];
  modified: ModifiedBlock[];
}

export interface NoiseKeyStats {
  seen: number;
  irrelevantFlips: number;
  probeVolatile: boolean;
}

export type NoiseState = Record<string, NoiseKeyStats>;

export interface ChangeObservation {
  intervalSec: number;
  changed: boolean;
}
