import { PATTERN_RULES } from "./patterns";
import { GENERIC_MESSAGE, phraseIndex } from "./rules";
import {
  clamp,
  countSentences,
  maskNoise,
  normaliseKey,
  tokenise,
  type Token,
} from "./text";
import type {
  Analysis,
  DetectorOptions,
  Issue,
  Severity,
} from "./types";

const SEVERITY_RANK: Record<Severity, number> = {
  strong: 0,
  moderate: 1,
  context: 2,
};

const SEVERITY_POINTS: Record<Severity, number> = {
  strong: 10,
  moderate: 5,
  context: 2,
};

/** Em dashes per 100 words above which the formatting tell becomes an issue. */
const EM_DASH_DENSITY_LIMIT = 1.5;

function phraseIssues(
  tokens: Token[],
  text: string,
): Issue[] {
  const issues: Issue[] = [];
  const { byKey, maxTokens } = phraseIndex;

  for (let i = 0; i < tokens.length; i += 1) {
    const maxLength = Math.min(maxTokens, tokens.length - i);
    for (let length = maxLength; length >= 1; length -= 1) {
      const first = tokens[i];
      const last = tokens[i + length - 1];
      if (!first || !last) continue;

      const key = tokens
        .slice(i, i + length)
        .map((token) => token.key)
        .join(" ");
      const rule = byKey.get(key);
      if (!rule) continue;

      issues.push({
        ruleId: rule.id,
        start: first.start,
        end: last.end,
        text: text.slice(first.start, last.end),
        severity: rule.severity,
        kind: "phrase",
        message: GENERIC_MESSAGE[rule.severity],
        suggestions: rule.suggestions,
        score: rule.score,
      });
      i += length - 1;
      break;
    }
  }

  return issues;
}

function patternIssues(masked: string, text: string): Issue[] {
  const issues: Issue[] = [];

  for (const rule of PATTERN_RULES) {
    const regex = new RegExp(rule.regex.source, rule.regex.flags);
    for (const match of masked.matchAll(regex)) {
      const start = match.index ?? 0;
      const value = match[0];
      if (value.length === 0) continue;
      issues.push({
        ruleId: `pattern:${rule.id}`,
        start,
        end: start + value.length,
        text: text.slice(start, start + value.length),
        severity: rule.severity,
        kind: "pattern",
        message: rule.message,
        suggestions: rule.suggestions,
        score: rule.score,
      });
    }
  }

  return issues;
}

/**
 * Keeps the longest issue when ranges overlap. This prevents "it's important
 * to note" from also reporting "important", and keeps output density honest.
 */
function resolveOverlaps(issues: Issue[]): Issue[] {
  const ranged = issues
    .filter((issue) => !issue.document)
    .sort(
      (a, b) =>
        a.start - b.start ||
        b.end - b.start - (a.end - a.start) ||
        b.score - a.score,
    );
  const kept: Issue[] = [];
  let lastEnd = -1;

  for (const issue of ranged) {
    if (issue.start < lastEnd) continue;
    kept.push(issue);
    lastEnd = issue.end;
  }

  return kept;
}

function formattingIssues(text: string, words: number): Issue[] {
  const emDashes = [...text].filter((character) => character === "—").length;
  if (emDashes < 3) return [];

  // Short drafts use a 20-word floor so three dashes in a sentence still count.
  const per100 = (emDashes / Math.max(words, 20)) * 100;
  if (per100 < EM_DASH_DENSITY_LIMIT) return [];

  return [
    {
      ruleId: "format:em-dash-overuse",
      start: 0,
      end: 0,
      text: "",
      severity: "moderate",
      kind: "format",
      message: `${emDashes} em dashes in ${words} words. Use commas, colons, or full stops.`,
      suggestions: [],
      score: 50,
      document: true,
    },
  ];
}

export function scoreIssues(issues: readonly Issue[], words: number): number {
  if (issues.length === 0) return 0;
  const points = issues.reduce(
    (total, issue) =>
      total + SEVERITY_POINTS[issue.severity] * (issue.score / 100),
    0,
  );
  // Short drafts get a floor so one cliché in 20 words is not scored 100.
  const density = points / (Math.max(words, 50) / 100);
  return Math.round(clamp(100 * (1 - Math.exp(-density / 70)), 0, 100));
}

export function analyze(
  text: string,
  options: DetectorOptions = {},
): Analysis {
  const minSeverity = options.minSeverity ?? "moderate";
  const contextThreshold = options.contextRepeatThreshold ?? 2;
  const checkFormatting = options.checkFormatting ?? true;

  if (text.trim().length === 0) {
    return {
      score: 0,
      issues: [],
      stats: {
        characters: text.length,
        words: 0,
        sentences: 0,
        issues: 0,
        issuesPer100Words: 0,
      },
    };
  }

  const masked = maskNoise(text);
  // Patterns use straight apostrophes; normalising preserves every offset.
  const patternText = masked.replace(/[’‘]/g, "'");
  const tokens = tokenise(masked);
  const words = tokens.length;

  const raw = [
    ...phraseIssues(tokens, text),
    ...patternIssues(patternText, text),
  ];

  const counts = new Map<string, number>();
  for (const issue of raw) {
    counts.set(issue.ruleId, (counts.get(issue.ruleId) ?? 0) + 1);
  }

  const ignoredRules = new Set(options.ignoredRules ?? []);
  const customWords = new Set(
    (options.customWords ?? []).map((word) => normaliseKey(word)),
  );

  const severityFiltered = raw.filter((issue) => {
    if (ignoredRules.has(issue.ruleId)) return false;
    if (customWords.has(normaliseKey(issue.text))) return false;
    if (SEVERITY_RANK[issue.severity] > SEVERITY_RANK[minSeverity]) {
      return false;
    }
    if (
      issue.severity === "context" &&
      (counts.get(issue.ruleId) ?? 0) < contextThreshold
    ) {
      return false;
    }
    return true;
  });

  const issues = resolveOverlaps(severityFiltered);
  if (checkFormatting) {
    issues.push(...formattingIssues(masked, words));
  }
  issues.sort((a, b) => a.start - b.start || b.end - a.end);

  return {
    score: scoreIssues(issues, words),
    issues,
    stats: {
      characters: text.length,
      words,
      sentences: countSentences(text),
      issues: issues.length,
      issuesPer100Words:
        words === 0 ? 0 : Math.round((issues.length / words) * 1000) / 10,
    },
  };
}
