import type { GoalSpec } from "@diffwise/types";

const MAX_KEYWORDS = 60;
const MAX_PATTERNS = 10;
const MAX_PATTERN_LENGTH = 120;
const NESTED_QUANTIFIER = /\([^)]*[+*][^)]*\)[+*{]/;
const BACKREFERENCE = /\\[1-9]/;
const ANY_CHANGE_GOAL = /\b(any|every|all)\s+(change|update|edit|modification)s?\b/i;
const STOP_WORDS = new Set([
  "the", "and", "for", "with", "when", "that", "this", "from", "into", "about", "notify", "alert", "tell",
  "know", "let", "page", "website", "site", "changes", "change", "updates", "update", "any", "new", "our", "their",
]);

export const isSafePattern = (pattern: string): boolean => {
  if (pattern.length === 0 || pattern.length > MAX_PATTERN_LENGTH) return false;
  if (NESTED_QUANTIFIER.test(pattern) || BACKREFERENCE.test(pattern)) return false;
  try {
    new RegExp(pattern, "iu");
    return true;
  } catch {
    return false;
  }
};

const uniqueLower = (values: readonly string[], limit: number, maxLength: number): string[] => [
  ...new Set(values.map((value) => value.toLowerCase().replace(/\s+/g, " ").trim()).filter((value) => value.length > 1 && value.length <= maxLength)),
].slice(0, limit);

export const sanitizeGoalSpec = (spec: GoalSpec): GoalSpec => ({
  mode: spec.mode === "any" ? "any" : "targeted",
  keywords: uniqueLower(spec.keywords, MAX_KEYWORDS, 60),
  patterns: spec.patterns.filter(isSafePattern).slice(0, MAX_PATTERNS),
  sections: uniqueLower(spec.sections, 20, 80),
  rubric: spec.rubric.trim().slice(0, 1000),
});

export const heuristicGoalSpec = (goal: string): GoalSpec => {
  const keywords = goal
    .toLowerCase()
    .split(/[^\p{L}\p{N}$€£₹%]+/u)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
  return sanitizeGoalSpec({
    mode: ANY_CHANGE_GOAL.test(goal) || keywords.length === 0 ? "any" : "targeted",
    keywords,
    patterns: [],
    sections: [],
    rubric: goal,
  });
};
