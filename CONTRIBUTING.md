# Contributing to unSlop

unSlop is a local-first Chrome extension. Contributions are welcome, especially
new detector rules with tests, UI accessibility fixes, and browser adapters for
real editors. Keep the project deterministic, private, and small.

## Ground rules

- No runtime network requests, telemetry, accounts, or model calls.
- `src/core/` stays DOM-free and Chrome-free; put browser behavior in
  `src/extension/`.
- Prefer the standard library and existing helpers. Add a runtime dependency
  only when the alternative is materially worse.
- Keep the production bundle under the 180 KiB budget enforced by
  `scripts/build.ts`.
- Do not hand-edit `src/core/data/phrases.json`; regenerate it with
  `bun run corpus`.

## Set up

Requirements: Bun 1.3+ and Chrome 105+.

```bash
bun install
bun run check
bun test
bun run build
```

Load `dist/` as an unpacked extension from `chrome://extensions` (enable
**Developer mode**). The browser smoke test needs Playwright Chromium:

```bash
bunx playwright install --with-deps chromium
bun run verify:extension
```

## Before opening a pull request

Run the checks that cover your change:

```bash
bun run check
bun test
bun run corpus:check   # detector data changes only
bun run build
bun run verify:extension   # extension surface changes
```

- Add a focused test for every detector behavior change.
- Add or update tests when changing settings sanitisation, masking, offsets, or
  rewrite adapters.
- Update `README.md` only for user-visible behavior, installation, privacy, or
  limitations.
- Include the text that triggered a false positive or missed detection in a bug
  report, but never paste private content.
- Keep generated artifacts such as `dist/` out of commits.

## Commit format

Use the repository's conventional format:

```text
<area>::<type>(<scope>): <subject>
```

Areas: `core`, `extension`, `ui`, `test`, `docs`, `build`, `config`. Types:
`feat`, `fix`, `chore`, `docs`, `test`, `refactor`, `perf`.

Examples:

```text
core::fix(detector): keep offsets stable across curly quotes
extension::feat(content): support plaintext-only editors
docs::docs(readme): document the beta release workflow
```

Keep commits scoped to one logical change. Explain why in the body when the
change is not obvious. Do not squash a review-ready branch unless maintainers
ask.

## Pull requests

- One focused change per pull request; split unrelated refactors.
- Describe the behavior change, the user-facing impact, and the checks you ran.
- Include before/after text for detector changes and a screenshot for visible UI
  changes.
- Call out tradeoffs, false-positive risk, and any surface that could not be
  verified in a browser.

## Reporting bugs

Open a GitHub issue with:

- Chrome version and operating system.
- The page/editor type (for example, GitHub comment box or a plain textarea).
- Minimal reproduction steps and expected behavior.
- The relevant text with sensitive details removed.

For privacy or security concerns, avoid posting exploit details publicly. Open
a minimal issue asking for a private channel instead.

## License

By contributing, you agree that your contributions are licensed under the MIT
License in [LICENSE](LICENSE).
