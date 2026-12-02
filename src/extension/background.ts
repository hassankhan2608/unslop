import type { ExtensionMessage } from "./shared/messages";

const BADGE_COLOURS = {
  clean: "#34d399",
  warn: "#fbbf24",
  bad: "#fb7185",
} as const;

chrome.runtime.onMessage.addListener((message: ExtensionMessage, sender) => {
  if (message.type !== "unslop:state") return;

  const tabId = sender.tab?.id;
  if (tabId === undefined) return;

  const { enabled, score, issueCount } = message.state;
  const text = enabled && issueCount > 0 ? String(issueCount) : "";
  void chrome.action.setBadgeText({ tabId, text }).catch(() => {});

  if (!text) return;
  const colour =
    score >= 50 ? BADGE_COLOURS.bad : score >= 20 ? BADGE_COLOURS.warn : BADGE_COLOURS.clean;
  void chrome.action
    .setBadgeBackgroundColor({ tabId, color: colour })
    .catch(() => {});
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "loading") {
    void chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
  }
});
