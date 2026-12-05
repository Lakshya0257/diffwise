import type { Block, BlockDiff, GoalSpec } from "@tripwire/types";
import { sha256Hex } from "utils";

export type BlockMatcher = (block: Block) => boolean;

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const keywordRegExp = (keywords: readonly string[]): RegExp | null => {
  if (keywords.length === 0) return null;
  const alternatives = keywords
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((keyword) => (/^[\p{L}\p{N}]/u.test(keyword) ? `(?<![\\p{L}\\p{N}])${escapeRegExp(keyword)}` : escapeRegExp(keyword)));
  return new RegExp(alternatives.join("|"), "iu");
};

export const compileGoalMatcher = (spec: GoalSpec): BlockMatcher => {
  if (spec.mode === "any") return () => true;
  const keywords = keywordRegExp(spec.keywords);
  const patterns = spec.patterns.flatMap((pattern) => {
    try {
      return [new RegExp(pattern, "iu")];
    } catch {
      return [];
    }
  });
  const sections = spec.sections.map((value) => value.toLowerCase());
  return (block) => {
    const heading = block.heading?.toLowerCase() ?? "";
    if (heading && sections.some((fragment) => heading.includes(fragment))) return true;
    const haystack = heading ? `${heading} ${block.text}` : block.text;
    if (keywords?.test(haystack)) return true;
    return patterns.some((pattern) => pattern.test(block.text));
  };
};

export const filterDiffByMatcher = (diff: BlockDiff, matches: BlockMatcher): BlockDiff => ({
  added: diff.added.filter(matches),
  removed: diff.removed.filter(matches),
  modified: diff.modified.filter((pair) => matches(pair.before) || matches(pair.after)),
});

export const diffSignature = (diff: BlockDiff): string =>
  sha256Hex(
    [
      ...diff.added.map((block) => `+${block.hash}`),
      ...diff.removed.map((block) => `-${block.hash}`),
      ...diff.modified.map((pair) => `~${pair.before.hash}>${pair.after.hash}`),
    ]
      .sort()
      .join("|"),
  );
