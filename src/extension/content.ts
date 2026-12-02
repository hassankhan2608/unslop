import { analyze, matchCase, type Analysis, type Issue } from "../core";
import { findEditable, readText, replaceRange, selectRange, type EditableElement } from "./content/editable";
import { clearHighlights, highlightIssues } from "./content/highlight";
import { SlopPanel } from "./content/panel";
import { summarise, sendState, type ExtensionMessage } from "./shared/messages";
import { loadSettings, saveSettings, watchSettings, DEFAULT_SETTINGS, type Settings } from "./shared/settings";

const MAX_ANALYSED_CHARS = 50_000;
const ANALYSIS_DELAY_MS = 250;
const BLUR_DELAY_MS = 180;

let settings: Settings = DEFAULT_SETTINGS;
let active: EditableElement | null = null;
let current: Analysis | null = null;
let analysisTimer: number | undefined;
let blurTimer: number | undefined;

const panel = new SlopPanel({
  onApply(issue, replacement) {
    applySuggestion(issue, replacement);
  },
  onIgnore(ruleId) {
    ignoreRule(ruleId);
  },
  onSelect(issue) {
    if (!active || issue.document) return;
    selectRange(active, issue.start, issue.end);
  },
  onOpenSettings() {
    void chrome.runtime.openOptionsPage();
  },
});

function emptyAnalysis(): Analysis {
  return {
    score: 0,
    issues: [],
    stats: {
      characters: 0,
      words: 0,
      sentences: 0,
      issues: 0,
      issuesPer100Words: 0,
    },
  };
}

function runAnalysis(): void {
  analysisTimer = undefined;

  if (!active || !active.isConnected) {
    active = null;
    current = null;
    panel.setAnalysis(null);
    clearHighlights();
    sendState(summarise(emptyAnalysis(), settings.enabled));
    return;
  }

  if (!settings.enabled) {
    current = null;
    panel.hide();
    clearHighlights();
    sendState(summarise(emptyAnalysis(), false));
    return;
  }

  const fullText = readText(active);
  if (fullText.trim().length === 0) {
    current = null;
    panel.setAnalysis(null);
    clearHighlights();
    sendState(summarise(emptyAnalysis(), true));
    return;
  }

  const text = fullText.slice(0, MAX_ANALYSED_CHARS);
  const result = analyze(text, {
    minSeverity: settings.minSeverity,
    contextRepeatThreshold: settings.contextRepeatThreshold,
    checkFormatting: settings.checkFormatting,
    ignoredRules: settings.ignoredRules,
    customWords: settings.customWords,
  });

  current = result;
  panel.setAnalysis(result);
  panel.position(active);
  highlightIssues(active, result.issues);
  sendState(summarise(result, true));
}

function scheduleAnalysis(delay = ANALYSIS_DELAY_MS): void {
  if (analysisTimer !== undefined) window.clearTimeout(analysisTimer);
  analysisTimer = window.setTimeout(runAnalysis, delay);
}

function activate(element: EditableElement): void {
  if (active === element) {
    scheduleAnalysis(0);
    return;
  }
  active = element;
  panel.close();
  clearHighlights();
  scheduleAnalysis(0);
}

function applySuggestion(issue: Issue, replacement: string): void {
  const field = active;
  if (!field || issue.document) return;

  // The panel can be a few keystrokes stale. Never replace the wrong range.
  if (readText(field).slice(issue.start, issue.end) !== issue.text) {
    scheduleAnalysis(0);
    return;
  }

  if (
    replaceRange(field, issue.start, issue.end, matchCase(replacement, issue.text))
  ) {
    scheduleAnalysis(0);
  }
}

function ignoreRule(ruleId: string): void {
  if (settings.ignoredRules.includes(ruleId)) return;
  settings = {
    ...settings,
    ignoredRules: [...settings.ignoredRules, ruleId].slice(-300),
  };
  void saveSettings(settings);
  scheduleAnalysis(0);
}

function handleFocusIn(event: FocusEvent): void {
  const host = panelHost();
  if (host && event.composedPath().includes(host)) return;
  const element = findEditable(event.target);
  if (element) activate(element);
}

function panelHost(): Node | null {
  return document.getElementById("unslop-host");
}

function handleFocusOut(event: FocusEvent): void {
  const field = active;
  if (!field) return;
  const target = event.target;
  if (target !== field && !(target instanceof Node && field.contains(target))) {
    return;
  }

  const next = event.relatedTarget;
  if (next instanceof Node && panel.contains(next)) return;
  if (blurTimer !== undefined) window.clearTimeout(blurTimer);

  blurTimer = window.setTimeout(() => {
    blurTimer = undefined;
    if (active !== field) return;
    const focused = document.activeElement;
    if (focused === field || (focused instanceof Node && field.contains(focused))) {
      return;
    }
    active = null;
    current = null;
    panel.hide();
    clearHighlights();
    sendState(summarise(emptyAnalysis(), settings.enabled));
  }, BLUR_DELAY_MS);
}

function handleInput(event: Event): void {
  if (!active) return;
  const target = event.target;
  if (target !== active && !(target instanceof Node && active.contains(target))) {
    return;
  }
  scheduleAnalysis();
}

function reposition(): void {
  if (active && panel.isVisible()) panel.position(active);
}

function handlePointerDown(event: PointerEvent): void {
  if (!panel.isVisible()) return;
  const target = event.target;
  if (target instanceof Node && panel.contains(target)) return;
  panel.close();
}

function handleKeyDown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    panel.close();
    return;
  }

  if (event.altKey && event.shiftKey && event.key.toLowerCase() === "u") {
    event.preventDefault();
    if (active && !panel.isVisible()) runAnalysis();
    panel.toggle();
  }
}

async function initialise(): Promise<void> {
  settings = await loadSettings();
  const element = findEditable(document.activeElement);
  if (element) activate(element);
}

document.addEventListener("focusin", handleFocusIn, true);
document.addEventListener("focusout", handleFocusOut, true);
document.addEventListener("input", handleInput, true);
document.addEventListener("pointerdown", handlePointerDown, true);
document.addEventListener("keydown", handleKeyDown, true);
window.addEventListener("scroll", reposition, true);
window.addEventListener("resize", reposition);
watchSettings((next) => {
  settings = next;
  runAnalysis();
});

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse) => {
    if (message.type === "unslop:get-state") {
      sendResponse(
        summarise(current ?? emptyAnalysis(), settings.enabled && active !== null),
      );
      return false;
    }

    return false;
  },
);

void initialise();
