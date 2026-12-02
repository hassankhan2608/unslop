import type { Analysis, Severity } from "../../core";

export interface StateSummary {
  score: number;
  issueCount: number;
  enabled: boolean;
  words: number;
  top: Array<{
    text: string;
    message: string;
    severity: Severity;
  }>;
}

export type ExtensionMessage =
  | { type: "unslop:state"; state: StateSummary }
  | { type: "unslop:get-state" };

export function summarise(
  analysis: Analysis,
  enabled: boolean,
): StateSummary {
  return {
    score: analysis.score,
    issueCount: analysis.issues.length,
    enabled,
    words: analysis.stats.words,
    top: analysis.issues.slice(0, 3).map((issue) => ({
      text: issue.text,
      message: issue.message,
      severity: issue.severity,
    })),
  };
}

export function sendState(state: StateSummary): void {
  void chrome.runtime
    .sendMessage({
      type: "unslop:state",
      state,
    } satisfies ExtensionMessage)
    .catch(() => {
      // The extension was reloaded or the tab is closing.
    });
}
