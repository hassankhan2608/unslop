# unSlop

> Catch AI slop in anything you write. Local-first, no model, no network.

[![CI](https://github.com/hassankhan2608/unslop/actions/workflows/ci.yml/badge.svg)](https://github.com/hassankhan2608/unslop/actions/workflows/ci.yml)

**Status: beta.** The detector and UI are usable, but rules and surfaces may
still change. Tagged builds are published as prereleases.

unSlop is a Chrome extension that watches the text field you are editing, scores
it for AI-writing tells, highlights what it finds, and offers deterministic
rewrites. It is a small heuristic editor, not a chatbot: every rule is local,
readable, and testable.

![unSlop panel with score, issues, and rewrite buttons](docs/screenshot.png)

## What it does

- Scores prose from `0` (clean) to `100` (dense slop).
- Flags signature vocabulary (`delve`, `tapestry`, `leverage`), structural
  scaffolds ("in today's fast-paced world", "it's not just X, it's Y"), assistant
  boilerplate, and em-dash overuse.
- Highlights issues inline in `contentEditable` editors using the CSS Custom
  Highlight API, without mutating the editor's DOM.
- Offers safe, hand-written replacements for common tells, or lets you ignore a
  rule or add a custom word.
- Shows a score chip beside the field, a popup summary, and a settings page.
- Keeps a per-tab issue-count badge.
- Stores settings in `chrome.storage.sync`; page text never leaves the tab.

## Install

Requirements: Chrome or Edge 105+, [Bun](https://bun.sh/) 1.3+ for building.

```bash
bun install
bun run build
```

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**,
and select the generated `dist/` directory. Reload the extension after a build.

## Releases

Because the project is in beta, `.github/workflows/release.yml` publishes
GitHub releases as **prereleases**. Each release contains an
`unslop-<tag>.zip` built from `dist/`; unzip it and load the directory unpacked.
The workflow also runs typecheck, unit tests, the corpus check, the build, and
the Playwright browser smoke test before publishing. To cut a beta release:

```bash
git tag v0.1.0-beta.1
git push origin v0.1.0-beta.1
```

The tag must start with `v`. A maintainer can also run the **Release (beta)**
workflow manually against an existing tag.

## Use

1. Focus any supported text field. A small score chip appears beside it.
2. Click the chip to see issues. Click a quote to select the range in the field,
   a replacement button to apply it, or **Ignore** to suppress that rule.
3. Press `Alt+Shift+U` to toggle the panel. Click the toolbar icon for the popup,
   or open **Settings** to change severity, formatting checks, ignored rules, and
   custom words.

Mouse interaction with the panel keeps the editor focused, so suggestions apply
without losing your caret.

## How detection works

The detector is a pure function over a string:

```text
text -> mask noise -> tokenise -> phrase index + regex patterns
     -> filter by severity/context/ignored rules -> resolve overlaps
     -> score -> issues with ranges
```

- **Noise masking.** URLs, email addresses, inline code, and fenced code blocks
  are replaced with spaces before matching. Offsets stay stable.
- **Phrase index.** The corpus is normalised into a `Map` keyed by lowercase
  phrase. At each token the detector tries the longest phrase first, so
  "it's important to note" wins over "important".
- **Structural patterns.** Eight conservative regex rules cover scaffolds that a
  word list cannot see, such as contrast-and-reveal and vague authority.
- **Confidence tiers.** The corpus marks entries red, orange, or yellow. They map
  to `strong`, `moderate`, and `context`; context-only rules appear only after
  the configured repeat threshold.
- **Overlap resolution.** The longest range wins; ties prefer the stronger rule.
  This keeps the issue list and score from double-counting one phrase.
- **Score.** Weighted issue points are turned into a per-100-word density, with a
  50-word floor, then squashed into `0..100`:

  ```text
  score = round(100 * (1 - exp(-density / 70)))
  ```

  The score is a reading aid, not a verdict. A short draft with one strong tell
  should not be treated the same as a 2,000-word page with the same tell.

### Rules and rewrites

- 558 word/phrase/context entries derived from the
  758-entry [Corpus of AI Clichés](https://github.com/AIStoryHub/AIStoryHub_LLM_Cliche_Corpus)
  (MIT). The full source is kept for provenance; `bun run corpus` regenerates
  the compact file from it, and `bun run corpus:check` verifies it is current.
- 8 structural regex rules in `src/core/patterns.ts`.
- Hand-written replacements in `src/core/rules.ts`; no generated text. Some
  issues intentionally have no suggestion because a safe drop-in replacement
  does not exist. Deletions are represented by an empty replacement.

## Supported surfaces

- `<textarea>` and text-like `<input>` (`text`, `search`, `email`, `url`, `tel`).
- `contentEditable` regions, including `plaintext-only`.
- Cross-origin iframes that allow content scripts, via `all_frames`.

Not supported: `input[type=number|date|...]`, closed shadow-root editors, custom
canvas editors, and editors that do not expose their text through `value` or
`textContent`. For rich `contentEditable` markup, offsets follow text nodes; a
visual caret position may differ in heavily nested block markup.

## Privacy

- No network requests. No model calls. No telemetry.
- Only the focused field is read, and only in the tab where you are typing.
- URLs, emails, and code are masked before analysis.
- Settings are stored with `chrome.storage.sync`, which Chrome may sync through
  your browser account. Text is never written to storage.
- Permissions are deliberately small: `storage` plus a content script on
  `<all_urls>` so the editor works where you type. There is no `host_permissions`
  entry for network access.
- The popup and options pages are local extension pages; the build contains no
  remote code or inline scripts.

## Architecture

```text
src/
  core/                 DOM-free detector and data
    detector.ts         analysis pipeline, overlap resolution, score
    patterns.ts         structural regex rules
    rules.ts            phrase index and deterministic suggestions
    text.ts             masking, normalisation, tokenisation
    types.ts            public types
    data/phrases.json   compact corpus derivative
  extension/            browser adapters; no core logic duplicated here
    content.ts          focus/input lifecycle, apply/ignore, messages
    content/            editable adapters, highlights, shadow-DOM panel
    background.ts       per-tab issue badge
    popup/              score summary and enable toggle
    options/            settings form
    shared/             settings storage and message contracts
tests/                  unit tests for core, text, and settings
scripts/
  bench.ts              repeatable detector benchmark
  build.ts              Bun.build + static copy + size budget
  corpus.ts             regenerate compact detector data from the corpus
  icons.ts              dependency-free PNG icon generator
  verify-extension.ts   Playwright smoke test with unpacked extension
.github/workflows/       CI and beta release automation
```

`src/core` has no DOM or Chrome APIs, which is why its tests run in milliseconds.

## Development

```bash
bun run check              # TypeScript, strict + noUncheckedIndexedAccess
bun test                   # unit tests
bun run build              # production bundle into dist/
bun run dev                # rebuild on src/ changes
bun run bench              # detector latency and issue counts
bun run corpus:check       # detector data matches the source corpus
bun run verify:extension   # build + Playwright smoke test
```

The browser smoke test loads `dist/` unpacked, types into a textarea and a
`contentEditable` region, applies suggestions, checks the CSS highlight registry
and the keyboard shortcut, and opens the popup and options pages. It also checks
that restoring an ignored rule does not discard unsaved form fields. It needs
Playwright's Chromium:

```bash
bunx playwright install --with-deps chromium
bun run verify:extension
```

## Performance

Measured on the development machine (arm64 Linux, Bun 1.4.5) with a repeated
slop-heavy sentence, averaged over 20 runs after 5 warmups (`bun run bench`):

| Input | Time per analysis | Issues |
|---|---:|---:|
| 450 words / 2.5 KiB | ~3.8 ms | 97 |
| 7,500 words / 42.1 KiB | ~63 ms | 1,571 |

Analysis is debounced by 250 ms while typing, and the extension caps a single
document at 50,000 characters. The production build is **80.2 KiB on disk**
(about 76 KiB of JS/CSS/HTML/JSON plus icons); the build fails above a 180 KiB
asset budget. It has no runtime dependencies.

## Tests and evidence

```text
bun test               29 pass, 0 fail
bun run check          clean
bun run build          80.2 KiB on disk (76 KiB text assets)
bun run verify:extension  PASS (textarea + contentEditable, keyboard, popup, options, storage)
```

The screenshot above is produced by the smoke test against the real unpacked
build. CI runs the same smoke test on every push, pull request, and release.
Browser verification is limited to Chromium; no other engine is targeted.

## Limitations

- Heuristic, not a grammar checker or a detector with ground truth. False
  positives happen; use **Ignore** and custom words to calibrate it.
- Suggestions are blunt on purpose. Review every replacement; some rules only
  flag and do not rewrite.
- Only the focused field is analysed. Page-wide scans are not performed.
- Very long documents are truncated at 50,000 characters for responsiveness.
- Rich editors with nested markup can make `contentEditable` offset mapping
  approximate; native undo is preserved where `execCommand` is available.
- The corpus is English-centric; other languages may produce noise.

## Prior art

- [Harper](https://github.com/automattic/harper) — offline grammar checking in
  Rust; broader grammar engine, not a slop catalogue.
- [LanguageTool](https://languagetool.org/) — open-source proofreading with
  rule packs; server or local deployment.
- [Grammarly](https://www.grammarly.com/) — cloud writing assistant.
- [The Corpus of AI Clichés](https://github.com/AIStoryHub/AIStoryHub_LLM_Cliche_Corpus)
  — the MIT-licensed 758-entry corpus used here.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks, detector-rule guidance,
commit format, and pull-request expectations. Keep the extension local-first: no
runtime network calls, telemetry, or model APIs.

## License

MIT. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
for the corpus attribution.
