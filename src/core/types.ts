export type Confidence = "red" | "orange" | "yellow";

export type Severity = "strong" | "moderate" | "context";

export type IssueKind = "phrase" | "pattern" | "format";

export interface Issue {
  /** Stable rule identifier, e.g. `phrase:delve`. */
  ruleId: string;
  /** Inclusive start offset in the analysed text. */
  start: number;
  /** Exclusive end offset in the analysed text. */
  end: number;
  /** Original text covered by the issue. Empty for document-level issues. */
  text: string;
  severity: Severity;
  kind: IssueKind;
  message: string;
  /** Replacements that preserve meaning. Empty when removal is the only option. */
  suggestions: string[];
  /** 0–100 rule strength from the source corpus. */
  score: number;
  /** True when the issue applies to the whole document, not a range. */
  document?: boolean;
}

export interface AnalysisStats {
  characters: number;
  words: number;
  sentences: number;
  issues: number;
  issuesPer100Words: number;
}

export interface Analysis {
  /** 0 (clean) – 100 (dense slop). */
  score: number;
  issues: Issue[];
  stats: AnalysisStats;
}

export interface DetectorOptions {
  /** Drop issues below this severity. Defaults to `moderate`. */
  minSeverity?: Severity;
  /** Include yellow-tier rules once they repeat this many times. Defaults to 2. */
  contextRepeatThreshold?: number;
  /** Treat em-dash overuse as an issue. Defaults to true. */
  checkFormatting?: boolean;
  /** Rule ids to suppress. */
  ignoredRules?: string[];
  /** Exact terms to suppress, matched case-insensitively. */
  customWords?: string[];
}

export interface PhraseEntry {
  /** Original term from the corpus. */
  t: string;
  /** 0–100 strength score. */
  s: number;
  /** Corpus category key. */
  c: string;
  /** Corpus confidence tier. */
  k: Confidence;
}
