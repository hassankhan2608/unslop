export interface Token {
  /** Normalised lowercase token used for phrase lookup. */
  key: string;
  start: number;
  end: number;
}

const TOKEN_RE = /\p{L}[\p{L}\p{N}'’-]*/gu;

/**
 * Offsets that should never be treated as prose: URLs, emails, inline code and
 * fenced code. Replacing them with spaces keeps every other offset stable.
 */
const NOISE_RE =
  /```[\s\S]*?```|`[^`\n]*`|https?:\/\/[^\s<>"')\]]+|\bwww\.[^\s<>"')\]]+|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/giu;

export function maskNoise(text: string): string {
  return text.replace(NOISE_RE, (match) => " ".repeat(match.length));
}

/**
 * Normalises a phrase the same way tokens are normalised, so corpus punctuation
 * ("it's important to note", "end-to-end") matches naturally.
 */
export function normaliseKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .replace(/^'+|'+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenise(text: string): Token[] {
  const tokens: Token[] = [];
  for (const match of text.matchAll(TOKEN_RE)) {
    const start = match.index ?? 0;
    const value = match[0];
    tokens.push({ key: normaliseKey(value), start, end: start + value.length });
  }
  return tokens;
}

export function countSentences(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length === 0) return 0;
  const endings = trimmed.match(/[.!?]+(?=\s|$)/g)?.length ?? 0;
  return endings === 0 ? 1 : endings;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Capitalises the first letter, leaving the rest of the replacement intact. */
export function matchCase(replacement: string, original: string): string {
  if (replacement.length === 0) return replacement;
  const first = original.trimStart()[0];
  if (!first) return replacement;

  const firstReplacement = replacement[0] ?? "";
  const isUpper = first === first.toUpperCase() && first !== first.toLowerCase();
  const isLower = first === first.toLowerCase() && first !== first.toUpperCase();
  if (isUpper) return firstReplacement.toUpperCase() + replacement.slice(1);
  if (isLower) return firstReplacement.toLowerCase() + replacement.slice(1);
  return replacement;
}
