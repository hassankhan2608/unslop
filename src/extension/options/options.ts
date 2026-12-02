import {
  DEFAULT_SETTINGS,
  loadSettings,
  sanitiseSettings,
  saveSettings,
  type Settings,
} from "../shared/settings";

function element<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing element: ${selector}`);
  return node;
}

const form = element<HTMLFormElement>("#settings-form");
const enabled = element<HTMLInputElement>("#enabled");
const minSeverity = element<HTMLSelectElement>("#minSeverity");
const threshold = element<HTMLInputElement>("#threshold");
const formatting = element<HTMLInputElement>("#formatting");
const ignoredList = element<HTMLUListElement>("#ignored");
const clearIgnored = element<HTMLButtonElement>("#clearIgnored");
const customWords = element<HTMLTextAreaElement>("#customWords");
const reset = element<HTMLButtonElement>("#reset");
const status = element<HTMLElement>("#status");

let settings: Settings = DEFAULT_SETTINGS;
let statusTimer: number | undefined;

function announce(message: string, isError = false): void {
  status.textContent = message;
  status.style.color = isError ? "var(--bad)" : "var(--ok)";
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    status.textContent = "";
  }, 2200);
}

function renderIgnored(): void {
  ignoredList.replaceChildren();
  if (settings.ignoredRules.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "None yet. Ignore a rule from the field panel.";
    ignoredList.append(empty);
    clearIgnored.disabled = true;
    return;
  }

  clearIgnored.disabled = false;
  for (const rule of settings.ignoredRules) {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = rule;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.textContent = "Restore";
    remove.addEventListener("click", () => {
      settings = {
        ...readForm(),
        ignoredRules: settings.ignoredRules.filter((value) => value !== rule),
      };
      render();
      void persist();
    });
    item.append(label, remove);
    ignoredList.append(item);
  }
}

function render(): void {
  enabled.checked = settings.enabled;
  minSeverity.value = settings.minSeverity;
  threshold.value = String(settings.contextRepeatThreshold);
  formatting.checked = settings.checkFormatting;
  customWords.value = settings.customWords.join("\n");
  renderIgnored();
}

function readForm(): Settings {
  return sanitiseSettings({
    enabled: enabled.checked,
    minSeverity: minSeverity.value,
    contextRepeatThreshold: Number(threshold.value),
    checkFormatting: formatting.checked,
    ignoredRules: settings.ignoredRules,
    customWords: customWords.value.split(/\r?\n/),
  });
}

async function persist(): Promise<void> {
  try {
    await saveSettings(settings);
    announce("Saved");
  } catch {
    announce("Could not save settings", true);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  settings = readForm();
  render();
  void persist();
});

clearIgnored.addEventListener("click", () => {
  settings = { ...readForm(), ignoredRules: [] };
  render();
  void persist();
});

reset.addEventListener("click", () => {
  if (!window.confirm("Reset every unSlop setting?")) return;
  settings = DEFAULT_SETTINGS;
  render();
  void persist();
});

async function initialise(): Promise<void> {
  settings = await loadSettings();
  render();
}

void initialise();
