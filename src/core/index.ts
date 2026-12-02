export { analyze, scoreIssues } from "./detector";
export { PATTERN_RULES } from "./patterns";
export { GENERIC_MESSAGE, phraseIndex } from "./rules";
export { clamp, matchCase } from "./text";
export type {
  Analysis,
  AnalysisStats,
  Confidence,
  DetectorOptions,
  Issue,
  IssueKind,
  PhraseEntry,
  Severity,
} from "./types";
