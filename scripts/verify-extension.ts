import { chromium } from "playwright";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dist = join(import.meta.dir, "..", "dist");
const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>unSlop test</title>
<style>body{font:16px system-ui;padding:40px;max-width:720px}textarea{width:100%;height:120px;font:16px/1.5 system-ui;padding:12px}#ce{min-height:100px;border:1px solid #ccc;padding:12px;margin-top:20px}</style>
</head><body>
<h1>Draft</h1>
<textarea id="ta" placeholder="Write here"></textarea>
<div id="ce" contenteditable="true"></div>
</body></html>`;

const server = Bun.serve({
  port: 0,
  fetch(request) {
    return new URL(request.url).pathname === "/"
      ? new Response(html, { headers: { "content-type": "text/html" } })
      : new Response("not found", { status: 404 });
  },
});

const profile = await mkdtemp(join(tmpdir(), "unslop-profile-"));
const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  headless: true,
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
    "--no-first-run",
    "--no-default-browser-check",
  ],
});

try {
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.port}/`);
  await page.waitForSelector("#unslop-host", { state: "attached", timeout: 15_000 });

  const textarea = page.locator("#ta");
  await textarea.fill(
    "In today's fast-paced world, we need to delve into a robust landscape and leverage best practices.",
  );

  await page.locator("#unslop-host .chip").waitFor({ state: "visible" });
  await page.locator("#unslop-host .chip").click();
  await page.locator("#unslop-host .panel").waitFor({ state: "visible" });

  const quotes = await page.locator("#unslop-host .quote").allTextContents();
  if (!quotes.some((quote) => quote.includes("delve"))) {
    throw new Error(`Expected a delve issue, got: ${quotes.join(" | ")}`);
  }

  const delveIssue = page
    .locator("#unslop-host .issue")
    .filter({ hasText: "delve" })
    .first();
  await delveIssue.locator("button.suggestion").first().click();
  await page.waitForTimeout(250);
  const replaced = await textarea.inputValue();
  if (!replaced.includes("dig into")) {
    throw new Error(`Suggestion did not apply: ${replaced}`);
  }

  const editable = page.locator("#ce");
  await editable.fill(
    "Let's dive in. This is a testament to a multifaceted tapestry of ideas.",
  );
  await page.waitForTimeout(500);
  await page.locator("#unslop-host .chip").click();
  await page.locator("#unslop-host .panel").waitFor({ state: "visible" });
  const editableQuotes = await page.locator("#unslop-host .quote").allTextContents();
  if (!editableQuotes.some((quote) => quote.includes("tapestry"))) {
    throw new Error(`Expected a tapestry issue, got: ${editableQuotes.join(" | ")}`);
  }

  const tapestry = page
    .locator("#unslop-host .issue")
    .filter({ hasText: "tapestry" })
    .first();
  await tapestry.locator("button.suggestion").first().click();
  await page.waitForTimeout(250);
  if (!(await editable.innerText()).includes("mix")) {
    throw new Error("contentEditable suggestion did not apply");
  }

  const highlightCount = await page.evaluate(
    () => (CSS.highlights?.has("unslop") ? 1 : 0),
  );
  console.log(`contentEditable highlight registry: ${highlightCount ? "present" : "absent"}`);

  await page.keyboard.press("Escape");
  await page.locator("#unslop-host .panel").waitFor({ state: "hidden" });
  await page.keyboard.press("Alt+Shift+u");
  await page.locator("#unslop-host .panel").waitFor({ state: "visible" });

  await page.screenshot({ path: join(import.meta.dir, "..", "docs", "screenshot.png") });

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 10_000 }));
  const extensionId = new URL(worker.url()).host;

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.waitForSelector(".score-card");
  const popupText = await popup.locator("body").innerText();
  if (!popupText.includes("AI slop")) throw new Error("popup did not render");
  await popup.locator("label.switch").click();

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.waitForSelector("#settings-form");
  const emptyIgnored = await options.locator("#ignored").innerText();
  if (!emptyIgnored.includes("None yet")) {
    throw new Error(`unexpected ignored list: ${emptyIgnored}`);
  }
  await options.locator("#customWords").fill("delve");
  await options.locator('button[type="submit"]').click();
  await options.waitForTimeout(250);
  const stored = await options.evaluate(async () => {
    const result = await chrome.storage.sync.get("settings");
    return result.settings as { customWords?: string[] } | undefined;
  });
  if (!stored?.customWords?.includes("delve")) {
    throw new Error("options did not persist custom words");
  }

  await options.evaluate(async () => {
    const result = await chrome.storage.sync.get("settings");
    const settings = result.settings as Record<string, unknown>;
    settings.ignoredRules = ["phrase:delve"];
    await chrome.storage.sync.set({ settings });
  });
  await options.reload();
  await options.waitForSelector("#ignored .remove");
  await options.locator("#customWords").fill("kept across restore");
  await options.locator("#ignored .remove").first().click();
  await options.waitForTimeout(300);
  const afterRestore = await options.evaluate(async () => {
    const result = await chrome.storage.sync.get("settings");
    return result.settings as { customWords?: string[]; ignoredRules?: string[] };
  });
  if (
    !afterRestore.customWords?.includes("kept across restore") ||
    afterRestore.ignoredRules?.length !== 0
  ) {
    throw new Error("restoring an ignored rule lost unsaved form fields");
  }

  console.log("PASS: contentEditable rewrite, keyboard, popup, options and storage verified.");
} finally {
  await context.close();
  server.stop(true);
  await rm(profile, { recursive: true, force: true });
}
