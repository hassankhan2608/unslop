import phrasesJson from "./data/phrases.json";
import type { Confidence, PhraseEntry, Severity } from "./types";
import { normaliseKey } from "./text";

export interface PhraseRule {
  id: string;
  key: string;
  severity: Severity;
  score: number;
  suggestions: string[];
}

export interface PhraseIndex {
  byKey: Map<string, PhraseRule>;
  maxTokens: number;
}

const SEVERITY_BY_CONFIDENCE: Record<Confidence, Severity> = {
  red: "strong",
  orange: "moderate",
  yellow: "context",
};

/**
 * Hand-written replacements for the phrases people actually paste into an
 * editor. The corpus classifies; this map edits. No generated text, no model.
 */
const SUGGESTIONS: Record<string, string[]> = {
  "delve": ["dig"],
  "leverage": ["use"],
  "utilize": ["use"],
  "underscore": ["show"],
  "foster": ["build"],
  "streamline": ["simplify"],
  "elevate": ["improve"],
  "resonate": ["connect"],
  "robust": ["reliable"],
  "pivotal": ["key"],
  "multifaceted": ["complex"],
  "nuanced": ["subtle"],
  "tapestry": ["mix"],
  "realm": ["area"],
  "landscape": ["field"],
  "embark on a journey": ["start"],
  "a testament to": ["evidence of"],
  "is a testament to": ["is evidence of"],
  "stands as a testament to": ["shows"],
  "serves as a testament": ["shows"],
  "testament": ["evidence"],
  "rich tapestry": ["mix"],
  "in an ever-changing landscape": ["today"],
  "in today's rapidly evolving landscape": ["today"],
  "take a deep dive into": ["examine"],
  "dive into": ["explore"],
  "underscores its importance": ["shows its importance"],
  "underscores the need for": ["shows the need for"],
  "at the end of the day": ["ultimately"],
  "it's important to note": ["note that", ""],
  "it's worth noting": ["note that", ""],
  "in conclusion": ["to sum up", ""],
  "feel free to reach out": ["contact me"],
  "i hope this helps": [""],
  "let's dive in": ["let's start"],
  "here's the thing": [""],
  "in today's fast-paced world": ["today"],
  "game changer": ["big improvement"],
  "best practices": ["standard practice"],
  "end-to-end": ["full"],
  "actionable insights": ["useful findings"],
  "holistic approach": ["complete approach"],
  "move the needle": ["make a difference"],
  "low-hanging fruit": ["easy wins"],
  "think outside the box": ["think differently"],
  "when all is said and done": ["ultimately"],
  "last but not least": ["finally"],
  "to put it simply": ["simply"],
  "this underscores the importance of": ["this shows the importance of"],
  "this highlights the fact that": ["this shows that"],
  "a growing body of research": ["research"],
  "has garnered significant attention": ["has attracted attention"],
  "paving the way for": ["enabling"],
  "sheds light on": ["explains"],
  "at the forefront of": ["leading"],
  "in a nutshell": ["in short"],
  "food for thought": ["something to consider"],
  "speaks volumes": ["shows a lot"],
  "only time will tell": ["the outcome is unclear"],
  "the possibilities are endless": ["there are many options"],
  "ultimately the choice is yours": ["the choice is yours"],
  "in today's landscape": ["today"],
  "in a world where": ["when"],
};

export const GENERIC_MESSAGE: Record<Severity, string> = {
  strong: "Strong AI tell. Cut it or say the same thing plainly.",
  moderate: "Overused in AI writing. Check whether it earns its place.",
  context: "Context-dependent tell. Fine once, suspicious in clusters.",
};

function toRule(entry: PhraseEntry): PhraseRule | null {
  const key = normaliseKey(entry.t);
  if (!key || key.length < 2) return null;
  const severity = SEVERITY_BY_CONFIDENCE[entry.k];
  return {
    id: `phrase:${key}`,
    key,
    severity,
    score: entry.s,
    suggestions: SUGGESTIONS[key] ?? [],
  };
}

function buildIndex(entries: PhraseEntry[]): PhraseIndex {
  const byKey = new Map<string, PhraseRule>();
  let maxTokens = 1;

  for (const entry of entries) {
    const rule = toRule(entry);
    if (!rule) continue;
    const existing = byKey.get(rule.key);
    // Duplicate terms exist across subcategories. Keep the strongest signal.
    if (!existing || existing.score < rule.score) byKey.set(rule.key, rule);
    maxTokens = Math.max(maxTokens, rule.key.split(" ").length);
  }

  return { byKey, maxTokens };
}

export const phraseIndex = buildIndex(phrasesJson as PhraseEntry[]);
