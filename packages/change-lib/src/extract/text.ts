const RELATIVE_TIME = /\b(\d+|an?|one)\s+(second|sec|minute|min|hour|hr|day|week|month|year)s?\s+ago\b/gi;
const JUST_NOW = /\bjust now\b/gi;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const LONG_TOKEN = /\b[A-Za-z0-9_-]{32,}\b/g;
const CLOCK_TIME = /\b\d{1,2}:\d{2}(:\d{2})?\s?(am|pm)?\b/gi;

export const normalizeText = (input: string): string => input.normalize("NFKC").replace(/\s+/g, " ").trim();

export const maskVolatileTokens = (text: string): string =>
  text
    .replace(RELATIVE_TIME, "{ago}")
    .replace(JUST_NOW, "{ago}")
    .replace(UUID, "{uuid}")
    .replace(LONG_TOKEN, "{token}")
    .replace(CLOCK_TIME, "{time}");

const STOP_WORDS = new Set(["the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "is", "are", "at", "by"]);

export const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}$€£₹%.]+/u)
    .filter((token) => token.length > 0 && !STOP_WORDS.has(token));

export const jaccardSimilarity = (a: string, b: string): number => {
  const left = new Set(tokenize(a));
  const right = new Set(tokenize(b));
  if (left.size === 0 && right.size === 0) return 1;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared++;
  return shared / (left.size + right.size - shared);
};
