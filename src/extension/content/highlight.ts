import type { Issue } from "../../core";
import { rangeFromOffsets } from "./editable";

const HIGHLIGHT_NAME = "unslop";
const STYLE_ID = "unslop-highlight-style";

interface HighlightRegistryLike {
  set: (name: string, value: unknown) => void;
  delete: (name: string) => void;
}

interface HighlightConstructor {
  new (...ranges: Range[]): unknown;
}

function registry(): HighlightRegistryLike | null {
  if (!("highlights" in CSS)) return null;
  const highlights: unknown = CSS.highlights;
  if (!highlights || typeof highlights !== "object") return null;
  if (!("set" in highlights) || !("delete" in highlights)) return null;
  return highlights as HighlightRegistryLike;
}

function highlightConstructor(): HighlightConstructor | null {
  if (!("Highlight" in globalThis)) return null;
  const candidate: unknown = globalThis.Highlight;
  if (typeof candidate !== "function") return null;
  // Chrome's DOM types lag the shipped CSS Custom Highlight API.
  return candidate as HighlightConstructor;
}

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `::highlight(${HIGHLIGHT_NAME}) {
    background-color: rgba(251, 113, 133, 0.22);
    text-decoration: underline wavy rgba(251, 113, 133, 0.85);
    text-decoration-skip-ink: none;
  }`;
  document.documentElement.append(style);
}

/**
 * Uses the CSS Custom Highlight API, which paints ranges without mutating the
 * editor's DOM. That keeps undo, IME and rich-text behaviour intact.
 */
export function highlightIssues(
  root: HTMLElement,
  issues: readonly Issue[],
): void {
  if (!root.isContentEditable) return;

  const highlights = registry();
  const HighlightClass = highlightConstructor();
  if (!highlights || !HighlightClass) return;

  ensureStyle();
  const ranges = issues
    .filter((issue) => !issue.document)
    .map((issue) => rangeFromOffsets(root, issue.start, issue.end))
    .filter((range): range is Range => range !== null);

  if (ranges.length === 0) {
    highlights.delete(HIGHLIGHT_NAME);
    return;
  }

  highlights.set(HIGHLIGHT_NAME, new HighlightClass(...ranges));
}

export function clearHighlights(): void {
  registry()?.delete(HIGHLIGHT_NAME);
}
