import { clamp, type Analysis, type Issue } from "../../core";

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);
}

function suggestionLabel(replacement: string): string {
  return replacement.length === 0
    ? "Remove"
    : `Use “${escapeHtml(replacement)}”`;
}

export interface PanelCallbacks {
  onApply: (issue: Issue, replacement: string) => void;
  onIgnore: (ruleId: string) => void;
  onSelect: (issue: Issue) => void;
  onOpenSettings: () => void;
}

const MAX_RENDERED_ISSUES = 12;

export class SlopPanel {
  private readonly host: HTMLDivElement;
  private readonly shadow: ShadowRoot;
  private readonly chip: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly body: HTMLElement;
  private analysis: Analysis | null = null;
  private open = false;
  private visible = false;

  constructor(private readonly callbacks: PanelCallbacks) {
    this.host = document.createElement("div");
    this.host.id = "unslop-host";
    this.shadow = this.host.attachShadow({ mode: "open" });
    this.shadow.innerHTML = `<style>${STYLES}</style>
      <button class="chip" type="button" part="chip" aria-label="unSlop: analyse this field">
        <span class="ring" aria-hidden="true"></span>
        <span class="chip-score">0</span>
      </button>
      <section class="panel" role="dialog" aria-label="unSlop issues" hidden>
        <header class="head">
          <div>
            <p class="eyebrow">unSlop</p>
            <h2>Slop score <strong class="head-score">0</strong><span>/100</span></h2>
          </div>
          <button class="icon close" type="button" aria-label="Close">×</button>
        </header>
        <div class="meter" role="presentation"><span></span></div>
        <p class="summary"></p>
        <div class="body"></div>
        <footer class="foot">
          <span>Runs locally. Nothing is uploaded.</span>
          <button class="link settings" type="button">Settings</button>
        </footer>
      </section>`;

    this.chip = this.shadow.querySelector<HTMLButtonElement>(".chip")!;
    this.panel = this.shadow.querySelector<HTMLElement>(".panel")!;
    this.body = this.shadow.querySelector<HTMLElement>(".body")!;

    this.chip.addEventListener("click", () => this.toggle());
    this.shadow.querySelector(".close")?.addEventListener("click", () => {
      this.close();
    });
    this.shadow.querySelector(".settings")?.addEventListener("click", () => {
      this.callbacks.onOpenSettings();
    });
    this.panel.addEventListener("pointerdown", (event) => {
      // Keep the editor focused when the reader interacts with the panel.
      event.preventDefault();
    });
    this.panel.addEventListener("click", (event) => {
      this.handlePanelClick(event);
    });

    (document.body ?? document.documentElement).append(this.host);
    this.host.style.display = "none";
  }

  private handlePanelClick(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const button = target.closest<HTMLButtonElement>("button[data-action]");
    if (!button) return;

    const analysis = this.analysis;
    if (!analysis) return;
    const issueIndex = Number(button.dataset.issue);
    const issue = analysis.issues[issueIndex];
    if (!issue) return;

    if (button.dataset.action === "apply") {
      const suggestionIndex = Number(button.dataset.suggestion);
      const replacement = issue.suggestions[suggestionIndex];
      if (replacement === undefined) return;
      this.callbacks.onApply(issue, replacement);
      return;
    }

    if (button.dataset.action === "select") {
      this.callbacks.onSelect(issue);
      return;
    }

    if (button.dataset.action === "ignore") {
      this.callbacks.onIgnore(issue.ruleId);
    }
  }

  setAnalysis(analysis: Analysis | null): void {
    this.analysis = analysis;

    if (!analysis) {
      this.host.style.display = "none";
      this.visible = false;
      return;
    }

    const score = analysis.score;
    const level = score < 20 ? "ok" : score < 50 ? "warn" : "bad";
    this.chip.dataset.level = level;
    this.chip.style.setProperty("--score", String(score));
    this.chip.setAttribute(
      "aria-label",
      `unSlop: score ${score}, ${analysis.issues.length} issues`,
    );
    const chipScore = this.shadow.querySelector<HTMLElement>(".chip-score");
    if (chipScore) chipScore.textContent = String(score);

    const headScore = this.shadow.querySelector<HTMLElement>(".head-score");
    if (headScore) headScore.textContent = String(score);
    const meter = this.shadow.querySelector<HTMLElement>(".meter > span");
    if (meter) {
      meter.style.width = `${score}%`;
      meter.dataset.level = level;
    }
    const summary = this.shadow.querySelector<HTMLElement>(".summary");
    if (summary) {
      summary.textContent = analysis.issues.length
        ? `${analysis.issues.length} issue${analysis.issues.length === 1 ? "" : "s"} in ${analysis.stats.words} words`
        : `No AI tells in ${analysis.stats.words} words.`;
    }

    this.body.innerHTML = this.renderIssues(analysis);
    this.host.style.display = "block";
    this.visible = true;
    this.renderOpenState();
  }

  private renderIssues(analysis: Analysis): string {
    if (analysis.issues.length === 0) {
      return `<p class="clean"><span aria-hidden="true">✓</span> Nothing to fix. Keep it specific.</p>`;
    }

    const issues = analysis.issues
      .slice(0, MAX_RENDERED_ISSUES)
      .map((issue, index) => {
        const quote =
          issue.kind === "format"
            ? "Whole document"
            : `“${escapeHtml(issue.text)}”`;
        const suggestions = issue.suggestions
          .map(
            (replacement, suggestionIndex) =>
              `<button type="button" class="suggestion" data-action="apply" data-issue="${index}" data-suggestion="${suggestionIndex}">${suggestionLabel(replacement)}</button>`,
          )
          .join("");
        return `<li class="issue" data-severity="${issue.severity}">
          <span class="dot" aria-hidden="true"></span>
          <div class="issue-body">
            <button type="button" class="quote" data-action="select" data-issue="${index}" title="Select in the field">${quote}</button>
            <p class="message">${escapeHtml(issue.message)}</p>
            <div class="actions">
              ${suggestions}
              <button type="button" class="ghost" data-action="ignore" data-issue="${index}">Ignore</button>
            </div>
          </div>
        </li>`;
      })
      .join("");

    const hidden = analysis.issues.length - MAX_RENDERED_ISSUES;
    return `<ul class="issues">${issues}</ul>${
      hidden > 0
        ? `<p class="more">+${hidden} more. Fix the top issues first.</p>`
        : ""
    }`;
  }

  toggle(): void {
    this.open = !this.open;
    this.renderOpenState();
  }

  close(): void {
    this.open = false;
    this.renderOpenState();
  }

  private renderOpenState(): void {
    this.panel.hidden = !this.open;
    this.chip.setAttribute("aria-expanded", String(this.open));
  }

  position(field: HTMLElement): void {
    const rect = field.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      this.hide();
      return;
    }

    const margin = 8;
    const width = Math.min(360, window.innerWidth - margin * 2);
    const panelHeight = Math.min(460, window.innerHeight - 80);
    const left = clamp(rect.left, margin, window.innerWidth - width - margin);
    const fitsBelow =
      rect.bottom + 8 + 42 + panelHeight <= window.innerHeight - margin;
    const fitsAbove = rect.top - 8 - panelHeight >= margin;
    const above = !fitsBelow && fitsAbove;
    const below = Math.min(
      rect.bottom + 8,
      Math.max(margin, window.innerHeight - 42 - panelHeight),
    );

    this.host.style.left = `${left}px`;
    this.host.style.top = `${above ? rect.top : below}px`;
    this.host.dataset.above = String(above);
  }

  hide(): void {
    this.open = false;
    this.visible = false;
    this.host.style.display = "none";
    this.renderOpenState();
  }

  isVisible(): boolean {
    return this.visible;
  }

  contains(node: Node | null): boolean {
    return node !== null && this.host.contains(node);
  }
}

const STYLES = `
  :host {
    all: initial;
    position: fixed;
    z-index: 2147483647;
    color-scheme: dark;
    font: 13px/1.45 ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    color: #e6eaf2;
  }
  .chip { position: relative; }
  * { box-sizing: border-box; }
  button { font: inherit; }
  .chip {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 1px solid #2b3446;
    border-radius: 50%;
    background: #111827;
    color: #e6eaf2;
    cursor: pointer;
    box-shadow: 0 4px 16px rgba(0, 0, 0, .28);
  }
  .chip:hover { border-color: #52627d; }
  .ring {
    position: absolute;
    inset: 2px;
    border-radius: 50%;
    background: conic-gradient(var(--tone, #64748b) calc(var(--score, 0) * 1%), #1f2937 0);
    opacity: .85;
    pointer-events: none;
  }
  .chip-score {
    position: relative;
    font-weight: 700;
    font-size: 11px;
    letter-spacing: -.02em;
  }
  .chip[data-level="ok"] { --tone: #34d399; }
  .chip[data-level="warn"] { --tone: #fbbf24; }
  .chip[data-level="bad"] { --tone: #fb7185; }
  .panel {
    position: absolute;
    top: 42px;
    left: 0;
    width: min(360px, calc(100vw - 16px));
    max-height: min(460px, calc(100vh - 80px));
    overflow: auto;
    border: 1px solid #2b3446;
    border-radius: 14px;
    background: #0f172a;
    box-shadow: 0 24px 60px rgba(0, 0, 0, .42);
    padding: 14px;
  }
  :host([data-above="true"]) .panel {
    top: auto;
    bottom: 42px;
  }
  .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  .eyebrow { margin: 0 0 2px; color: #93a4bf; font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  h2 { margin: 0; font-size: 15px; font-weight: 500; color: #c7d2e4; }
  h2 strong { color: #fff; font-size: 22px; letter-spacing: -.04em; }
  h2 span { color: #64748b; font-size: 11px; }
  .icon { border: 0; background: transparent; color: #93a4bf; font-size: 20px; line-height: 1; cursor: pointer; padding: 2px 4px; }
  .icon:hover { color: #fff; }
  .meter { height: 4px; border-radius: 99px; background: #1e293b; overflow: hidden; margin: 10px 0 6px; }
  .meter > span { display: block; height: 100%; border-radius: inherit; background: #64748b; transition: width .18s ease; }
  .meter > span[data-level="ok"] { background: #34d399; }
  .meter > span[data-level="warn"] { background: #fbbf24; }
  .meter > span[data-level="bad"] { background: #fb7185; }
  .summary { margin: 0 0 10px; color: #93a4bf; font-size: 12px; }
  .issues { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .issue { display: grid; grid-template-columns: 8px 1fr; gap: 9px; padding: 9px; border: 1px solid #223049; border-radius: 10px; background: #111c30; }
  .dot { width: 7px; height: 7px; margin-top: 5px; border-radius: 50%; background: #fbbf24; }
  .issue[data-severity="strong"] .dot { background: #fb7185; }
  .issue[data-severity="context"] .dot { background: #60a5fa; }
  .quote { display: block; margin: 0 0 2px; padding: 0; border: 0; background: transparent; color: #f8fafc; font-weight: 600; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
  .quote:hover { color: #93c5fd; }
  .message { margin: 0 0 7px; color: #a8b6cb; font-size: 12px; }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; }
  .suggestion, .ghost {
    border: 1px solid #334155;
    border-radius: 7px;
    background: #1b2a43;
    color: #dbe6f6;
    padding: 3px 8px;
    font-size: 11px;
    cursor: pointer;
  }
  .suggestion:hover, .ghost:hover { border-color: #64748b; background: #223554; }
  .ghost { background: transparent; color: #8ea0ba; }
  .clean { margin: 8px 0; padding: 12px; border-radius: 10px; background: #0f2a22; color: #a7f3d0; font-size: 12px; }
  .clean span { margin-right: 6px; }
  .more { margin: 9px 0 0; color: #93a4bf; font-size: 11px; }
  .foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding-top: 10px; border-top: 1px solid #1e293b; color: #64748b; font-size: 10px; }
  .link { border: 0; background: transparent; color: #93c5fd; cursor: pointer; padding: 0; font-size: 11px; }
  .link:hover { text-decoration: underline; }
  @media (prefers-reduced-motion: reduce) { .meter > span { transition: none; } }
`;
