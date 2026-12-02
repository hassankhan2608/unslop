export type EditableElement =
  | HTMLTextAreaElement
  | HTMLInputElement
  | HTMLElement;

const TEXT_INPUT_TYPES: Record<string, true> = {
  text: true,
  search: true,
  email: true,
  url: true,
  tel: true,
};

export function findEditable(target: EventTarget | null): EditableElement | null {
  if (!(target instanceof HTMLElement)) return null;

  if (target instanceof HTMLTextAreaElement) {
    return target.disabled || target.readOnly ? null : target;
  }

  if (target instanceof HTMLInputElement) {
    if (target.disabled || target.readOnly) return null;
    return TEXT_INPUT_TYPES[target.type] ? target : null;
  }

  if (target.isContentEditable) {
    const root = target.closest<HTMLElement>(
      '[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]',
    );
    return root ?? target;
  }

  const role = target.closest<HTMLElement>('[role="textbox"]');
  return role?.isContentEditable ? role : null;
}

export function readText(element: EditableElement): string {
  if (
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLInputElement
  ) {
    return element.value;
  }
  return element.textContent ?? "";
}

function isTextField(
  element: EditableElement,
): element is HTMLTextAreaElement | HTMLInputElement {
  return (
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLInputElement
  );
}

export function rangeFromOffsets(
  root: HTMLElement,
  start: number,
  end: number,
): Range | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode() as Text | null;
  let position = 0;
  let startNode: Text | null = null;
  let endNode: Text | null = null;
  let startOffset = 0;
  let endOffset = 0;

  while (node) {
    const length = node.data.length;

    if (!startNode && start <= position + length) {
      startNode = node;
      startOffset = Math.max(0, start - position);
    }
    if (end <= position + length) {
      endNode = node;
      endOffset = Math.max(0, end - position);
      break;
    }

    position += length;
    node = walker.nextNode() as Text | null;
  }

  if (!startNode || !endNode) return null;

  const range = document.createRange();
  range.setStart(startNode, Math.min(startOffset, startNode.data.length));
  range.setEnd(endNode, Math.min(endOffset, endNode.data.length));
  return range;
}

export function selectRange(
  element: EditableElement,
  start: number,
  end: number,
): void {
  element.focus({ preventScroll: false });

  if (isTextField(element)) {
    const length = element.value.length;
    element.setSelectionRange(
      Math.min(start, length),
      Math.min(end, length),
      "forward",
    );
    return;
  }

  const range = rangeFromOffsets(element, start, end);
  if (!range) return;
  const selection = window.getSelection();
  if (!selection) return;
  selection.removeAllRanges();
  selection.addRange(range);
}

function dispatchInput(
  element: EditableElement,
  replacement: string,
): void {
  element.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      composed: true,
      inputType: "insertReplacementText",
      data: replacement,
    }),
  );
}

function replaceContentEditable(
  element: HTMLElement,
  start: number,
  end: number,
  replacement: string,
): boolean {
  const range = rangeFromOffsets(element, start, end);
  if (!range) return false;

  element.focus();
  const selection = window.getSelection();
  if (!selection) return false;
  selection.removeAllRanges();
  selection.addRange(range);

  // execCommand keeps the browser's native undo stack for contentEditable.
  const command = replacement.length === 0 ? "delete" : "insertText";
  if (document.execCommand(command, false, replacement)) return true;

  range.deleteContents();
  if (replacement.length > 0) {
    const text = document.createTextNode(replacement);
    range.insertNode(text);
    range.setStartAfter(text);
  }
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  dispatchInput(element, replacement);
  return true;
}

export function replaceRange(
  element: EditableElement,
  start: number,
  end: number,
  replacement: string,
): boolean {
  if (isTextField(element)) {
    const length = element.value.length;
    if (start < 0 || end > length || start > end) return false;

    element.focus();
    element.setRangeText(replacement, start, end, "end");
    dispatchInput(element, replacement);
    return true;
  }

  return replaceContentEditable(element, start, end, replacement);
}
