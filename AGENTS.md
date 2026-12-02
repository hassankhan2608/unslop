# AGENTS.md — unSlop

Rules for anyone (human or agent) changing this repository. The goal is a
small, fast, local-first extension that people can read and trust.

## Product contract

- unSlop detects AI-writing tells in **the focused text field** and offers
  deterministic rewrites. It is not a chatbot, grammar checker, or cloud service.
- No network requests, model calls, telemetry, accounts, or remote code.
- Page text is processed in the tab and never persisted. Settings may use
  `chrome.storage.sync`.
- Detection is heuristic. Never present a score as proof of authorship.
- Keep the extension usable offline after installation.

## Engineering ladder

Before writing code, stop at the first rung that solves the problem:

1. **YAGNI.** Do not build it until the requirement exists.
2. **Reuse.** Search the repository for an existing helper, type, or pattern.
3. **Standard library.** Prefer the platform over a package.
4. **Native platform.** Prefer the DOM, CSS, and Web APIs over a framework.
5. **One small dependency.** Justify it in the change; no runtime dependencies
   without a clear, measured need.
6. **One line.** Prefer the smallest correct expression.
7. **Minimum.** If the above cannot solve it, add the least code that can.

Do not add a build tool, UI framework, state library, or utility package for a
problem a small module already solves. Delete code your change makes obsolete.

## Architecture

- `src/core/` is DOM-free and Chrome-free. It must stay importable in Bun tests.
  `analyze(text, options)` is the public entry point.
- `src/extension/` contains adapters only. Do not duplicate tokenisation, phrase
  matching, scoring, or suggestion logic there.
- `content.ts` owns the focus/input lifecycle. `content/editable.ts` owns text
  ranges. `content/highlight.ts` paints ranges. `content/panel.ts` owns UI.
- Settings and message contracts live in `src/extension/shared/`; both popup and
  options use those types.
- Keep the shadow root **open**. It is required by the browser smoke test and
  makes debugging possible; do not put secrets in it.
- Prefer the CSS Custom Highlight API over DOM mutation. Preserve native undo
  where possible (`execCommand` for `contentEditable`, `setRangeText` for inputs).

## TypeScript and style

- Strict mode is non-negotiable, including `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, and `noUnusedLocals`.
- Named exports; no default exports. Prefer `const`; use guard clauses.
- Export concrete types. Do not publish contracts as `ReturnType<typeof fn>`.
- Use static imports for known modules. Dynamic imports need a runtime-selected
  module path; otherwise they are a build smell.
- Static string-keyed tables are `Record`; dynamic membership is `Set`.
- Avoid `any`, inline object casts, and redundant `clearTimeout` guards.
- Do not add one-expression wrapper functions without behavior.
- User-visible strings are short, specific, and actionable. No marketing voice.
- Escape page text before using it in HTML. Prefer `textContent`; panel HTML
  interpolation must go through the existing escaping helpers.

## Tests and verification

Run after the last edit, not between edits:

```bash
bun test
bun run check
bun run build
bun run verify:extension   # builds and drives real Chromium
```

- Every detector behavior change needs a test in `tests/detector.test.ts`.
- `src/core/data/phrases.json` is generated. Regenerate with `bun run corpus`;
  never hand-edit it. `bun run corpus:check` must pass.
- Text utilities and settings sanitisation have their own test files; add cases
  there instead of growing a catch-all test.
- The browser smoke test must keep covering: textarea detection, suggestion
  apply, `contentEditable` detection and apply, highlight registry, the keyboard
  shortcut, popup render, options render, settings persistence, and restoring an
  ignored rule without losing unsaved fields.
- A changed return value or printed message requires checking its callers' tests.
- Do not weaken assertions to make a test pass. If a contract changed, update the
  test to the new contract and say why.
- Report only checks you actually ran. "Build passes" means you ran it.

## Performance and privacy budgets

- Production assets must stay under **180 KiB**; the current build is about
  81 KiB including icons. `scripts/build.ts` enforces the budget.
- Analysis is debounced at 250 ms; a single document is capped at 50,000
  characters. Do not raise these without measuring on a micro-benchmark.
- Avoid allocating or copying text on every keystroke. Mask once, tokenise once,
  and reuse offsets.
- No `fetch`, `XMLHttpRequest`, WebSocket, `eval`, `Function`, remote scripts, or
  dynamic code loading in extension code.
- Read only the active field. Do not scan the page or persist page text.
- Permission changes require an explicit security rationale in the commit.

## Commits

Use one logical change per commit and the repository's conventional format:

```text
<area>::<type>(<scope>): <subject>
```

Allowed areas: `core`, `extension`, `ui`, `test`, `docs`, `build`, `config`.
Examples:

```text
core::feat(detector): add phrase index
extension::fix(content): keep focus when applying a rewrite
docs::docs(readme): document privacy model
```

Do not push. Do not squash unrelated work into one commit. Do not commit `dist/`,
`node_modules/`, or temporary verification artifacts.

## Definition of done

- The requested behavior works end to end.
- The cheapest relevant checks pass after the final edit.
- The bundle stays within budget and no new runtime dependency was added without
  justification.
- New behavior is tested; old tests that encoded the old behavior are updated.
- Documentation is updated only when user-visible behavior or architecture
  changes. Never describe unfinished work as done.
