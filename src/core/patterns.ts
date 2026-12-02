import type { Severity } from "./types";

export interface PatternRule {
  id: string;
  regex: RegExp;
  severity: Severity;
  score: number;
  message: string;
  suggestions: string[];
}

/**
 * Structural tells that cannot be found by phrase lookup alone. Patterns are
 * intentionally conservative: a false positive in someone's draft is worse
 * than a missed cliché.
 */
export const PATTERN_RULES: readonly PatternRule[] = [
  {
    id: "today-world",
    regex: /\bin today'?s (?:fast-paced|ever-changing|digital|modern|competitive) world\b/giu,
    severity: "strong",
    score: 96,
    message: "Temporal-landscape opener. Start with the actual point.",
    suggestions: ["today"],
  },
  {
    id: "not-just",
    regex: /\bit'?s not just ([^.!?]{2,50}), it'?s ([^.!?]{2,50})/giu,
    severity: "strong",
    score: 95,
    message: "Contrast-and-reveal scaffold. Say what it is.",
    suggestions: [],
  },
  {
    id: "heres-the-thing",
    regex: /\bhere'?s the thing\b/giu,
    severity: "strong",
    score: 90,
    message: "Reveal setup. Delete it and make the reveal.",
    suggestions: [""],
  },
  {
    id: "dive-in",
    regex: /\b(?:let'?s dive in|let'?s unpack|let me break this down for you)\b/giu,
    severity: "strong",
    score: 88,
    message: "Throat-clearing. Get to the substance.",
    suggestions: ["let's start"],
  },
  {
    id: "assistant-close",
    regex: /\b(?:i hope this helps|hope this helps|feel free to reach out|let me know if you have any questions)\b/giu,
    severity: "strong",
    score: 92,
    message: "Assistant boilerplate. Remove it from a human message.",
    suggestions: [""],
  },
  {
    id: "false-balance",
    regex: /\b(?:despite (?:its|the|these) challenges|challenges and opportunities)\b[^.!?]{0,80}/giu,
    severity: "moderate",
    score: 76,
    message: "Challenges-and-prospects pivot. Name the specific trade-off.",
    suggestions: [],
  },
  {
    id: "copulative-avoidance",
    regex: /\b(?:serves|stands) as (?:a|an|the)\b/giu,
    severity: "moderate",
    score: 60,
    message: "Copulative avoidance. Prefer `is` when it is true.",
    suggestions: ["is"],
  },
  {
    id: "vague-authority",
    regex: /\b(?:experts (?:say|argue|believe)|studies (?:show|suggest)|research (?:shows|suggests))\b/giu,
    severity: "moderate",
    score: 58,
    message: "Vague authority. Link the study or cut the claim.",
    suggestions: [],
  },
];
