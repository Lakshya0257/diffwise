import type { Block, BlockDiff, ModifiedBlock } from "@diffwise/types";
import { sha256Hex } from "utils";
import { jaccardSimilarity } from "../extract/text";

const PAIRING_THRESHOLD = 0.3;
const MAX_BUCKET_COMPARISONS = 2500;

export const fingerprintBlocks = (blocks: readonly Block[]): string =>
  sha256Hex(blocks.map((block) => block.hash).sort().join("|"));

export const isEmptyDiff = (diff: BlockDiff): boolean =>
  diff.added.length === 0 && diff.removed.length === 0 && diff.modified.length === 0;

const subtractMultiset = (source: readonly Block[], other: readonly Block[]): Block[] => {
  const available = new Map<string, number>();
  for (const block of other) available.set(block.hash, (available.get(block.hash) ?? 0) + 1);
  const remaining: Block[] = [];
  for (const block of source) {
    const count = available.get(block.hash) ?? 0;
    if (count > 0) available.set(block.hash, count - 1);
    else remaining.push(block);
  }
  return remaining;
};

const pairModified = (removed: Block[], added: Block[]): { modified: ModifiedBlock[]; removed: Block[]; added: Block[] } => {
  const addedByKey = new Map<string, Block[]>();
  for (const block of added) {
    const bucket = addedByKey.get(block.key) ?? [];
    bucket.push(block);
    addedByKey.set(block.key, bucket);
  }
  const candidates: Array<{ before: Block; after: Block; score: number }> = [];
  for (const before of removed) {
    const bucket = addedByKey.get(before.key) ?? [];
    const limit = Math.min(bucket.length, Math.max(1, Math.floor(MAX_BUCKET_COMPARISONS / Math.max(1, removed.length))));
    for (let index = 0; index < limit; index++) {
      const after = bucket[index] as Block;
      const score = jaccardSimilarity(before.text, after.text);
      if (score >= PAIRING_THRESHOLD) candidates.push({ before, after, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const usedBefore = new Set<Block>();
  const usedAfter = new Set<Block>();
  const modified: ModifiedBlock[] = [];
  for (const candidate of candidates) {
    if (usedBefore.has(candidate.before) || usedAfter.has(candidate.after)) continue;
    usedBefore.add(candidate.before);
    usedAfter.add(candidate.after);
    modified.push({ before: candidate.before, after: candidate.after });
  }
  return {
    modified,
    removed: removed.filter((block) => !usedBefore.has(block)),
    added: added.filter((block) => !usedAfter.has(block)),
  };
};

export const diffBlocks = (previous: readonly Block[], next: readonly Block[]): BlockDiff => {
  const removed = subtractMultiset(previous, next);
  const added = subtractMultiset(next, previous);
  if (removed.length === 0 || added.length === 0) return { added, removed, modified: [] };
  return pairModified(removed, added);
};

export const changedKeys = (diff: BlockDiff): Set<string> => {
  const keys = new Set<string>();
  for (const block of diff.added) keys.add(block.key);
  for (const block of diff.removed) keys.add(block.key);
  for (const pair of diff.modified) {
    keys.add(pair.before.key);
    keys.add(pair.after.key);
  }
  return keys;
};

export const diffSize = (diff: BlockDiff): number => diff.added.length + diff.removed.length + diff.modified.length;
