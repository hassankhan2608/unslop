import type { Severity } from "../../core";

export interface Settings {
  enabled: boolean;
  minSeverity: Severity;
  contextRepeatThreshold: number;
  checkFormatting: boolean;
  ignoredRules: string[];
  customWords: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  minSeverity: "moderate",
  contextRepeatThreshold: 2,
  checkFormatting: true,
  ignoredRules: [],
  customWords: [],
};

const STORAGE_KEY = "settings";
const SEVERITIES: Record<Severity, true> = {
  strong: true,
  moderate: true,
  context: true,
};

function uniqueStrings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= limit) break;
  }
  return result;
}

export function sanitiseSettings(value: unknown): Settings {
  if (typeof value !== "object" || value === null) return DEFAULT_SETTINGS;
  const input = value as Partial<Record<keyof Settings, unknown>>;
  const minSeverity =
    typeof input.minSeverity === "string" &&
    Object.hasOwn(SEVERITIES, input.minSeverity)
      ? (input.minSeverity as Severity)
      : DEFAULT_SETTINGS.minSeverity;

  return {
    enabled:
      typeof input.enabled === "boolean"
        ? input.enabled
        : DEFAULT_SETTINGS.enabled,
    minSeverity,
    contextRepeatThreshold:
      typeof input.contextRepeatThreshold === "number" &&
      Number.isFinite(input.contextRepeatThreshold)
        ? Math.min(10, Math.max(1, Math.round(input.contextRepeatThreshold)))
        : DEFAULT_SETTINGS.contextRepeatThreshold,
    checkFormatting:
      typeof input.checkFormatting === "boolean"
        ? input.checkFormatting
        : DEFAULT_SETTINGS.checkFormatting,
    ignoredRules: uniqueStrings(input.ignoredRules, 300),
    customWords: uniqueStrings(input.customWords, 300),
  };
}

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.sync.get({
    [STORAGE_KEY]: DEFAULT_SETTINGS,
  });
  return sanitiseSettings(stored[STORAGE_KEY]);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.sync.set({ [STORAGE_KEY]: sanitiseSettings(settings) });
}

export function watchSettings(
  callback: (settings: Settings) => void,
): () => void {
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ) => {
    if (area !== "sync" || !changes[STORAGE_KEY]) return;
    callback(sanitiseSettings(changes[STORAGE_KEY]?.newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
