import type { ExtensionMessage, StateSummary } from "../shared/messages";
import { loadSettings, saveSettings, type Settings } from "../shared/settings";

function element<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing element: ${selector}`);
  return node;
}

const enabled = element<HTMLInputElement>("#enabled");
const dial = element<HTMLElement>("#dial");
const score = element<HTMLElement>("#score");
const summary = element<HTMLElement>("#summary");
const words = element<HTMLElement>("#words");
const issues = element<HTMLElement>("#issues");
const issueList = element<HTMLUListElement>("#issue-list");
const optionsButton = element<HTMLButtonElement>("#options");

let settings: Settings;

function isState(value: unknown): value is StateSummary {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<StateSummary>;
  return (
    typeof candidate.score === "number" &&
    typeof candidate.issueCount === "number" &&
    typeof candidate.enabled === "boolean" &&
    typeof candidate.words === "number" &&
    Array.isArray(candidate.top)
  );
}

async function readState(): Promise<StateSummary | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return null;
  try {
    const response: unknown = await chrome.tabs.sendMessage(tab.id, {
      type: "unslop:get-state",
    } satisfies ExtensionMessage);
    return isState(response) ? response : null;
  } catch {
    // Restricted pages and pages loaded before installation have no script.
    return null;
  }
}

function renderEmpty(message: string): void {
  dial.style.setProperty("--score", "0");
  dial.removeAttribute("data-level");
  score.textContent = "–";
  summary.textContent = message;
  words.textContent = "";
  issues.hidden = true;
  issueList.replaceChildren();
}

function render(state: StateSummary | null): void {
  if (!settings.enabled) {
    renderEmpty("unSlop is off.");
    return;
  }
  if (!state || !state.enabled) {
    renderEmpty("Focus a text field to scan it.");
    return;
  }

  const level = state.score < 20 ? "ok" : state.score < 50 ? "warn" : "bad";
  dial.style.setProperty("--score", String(state.score));
  dial.dataset.level = level;
  score.textContent = String(state.score);
  summary.textContent =
    state.issueCount === 0
      ? "No AI tells found."
      : `${state.issueCount} issue${state.issueCount === 1 ? "" : "s"} to review.`;
  words.textContent = `${state.words} words scanned`;

  issueList.replaceChildren();
  for (const issue of state.top) {
    const item = document.createElement("li");
    const dot = document.createElement("span");
    dot.className = `dot ${issue.severity}`;
    const body = document.createElement("div");
    const quote = document.createElement("p");
    quote.className = "quote";
    quote.textContent = issue.text || "Whole document";
    const message = document.createElement("p");
    message.className = "message";
    message.textContent = issue.message;
    body.append(quote, message);
    item.append(dot, body);
    issueList.append(item);
  }

  if (state.issueCount > state.top.length) {
    const more = document.createElement("li");
    more.textContent = `+${state.issueCount - state.top.length} more in the field panel.`;
    issueList.append(more);
  }

  issues.hidden = state.issueCount === 0;
}

async function refresh(): Promise<void> {
  render(await readState());
}

optionsButton.addEventListener("click", () => {
  void chrome.runtime.openOptionsPage();
});

enabled.addEventListener("change", () => {
  settings = { ...settings, enabled: enabled.checked };
  void saveSettings(settings).then(refresh);
});

async function initialise(): Promise<void> {
  settings = await loadSettings();
  enabled.checked = settings.enabled;
  await refresh();
}

void initialise();
