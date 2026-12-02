import { watch as watchFiles } from "node:fs";
import { cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const DIST = join(ROOT, "dist");
const dev = process.argv.includes("--dev");
const watch = process.argv.includes("--watch");

const STATIC_FILES: ReadonlyArray<readonly [string, string]> = [
  ["src/extension/manifest.json", "manifest.json"],
  ["src/extension/popup/popup.html", "popup.html"],
  ["src/extension/popup/popup.css", "popup.css"],
  ["src/extension/options/options.html", "options.html"],
  ["src/extension/options/options.css", "options.css"],
  ["src/extension/shared/ui.css", "ui.css"],
  ["src/extension/icons/icon-16.png", "icons/icon-16.png"],
  ["src/extension/icons/icon-32.png", "icons/icon-32.png"],
  ["src/extension/icons/icon-48.png", "icons/icon-48.png"],
  ["src/extension/icons/icon-128.png", "icons/icon-128.png"],
];

async function totalSize(directory: string): Promise<number> {
  let total = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      total += await totalSize(path);
    } else {
      total += (await stat(path)).size;
    }
  }
  return total;
}

async function buildOnce(): Promise<void> {
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  const shared = {
    outdir: DIST,
    target: "browser" as const,
    minify: !dev,
    sourcemap: dev ? ("inline" as const) : ("none" as const),
  };

  const entries = [
    { entry: "src/extension/content.ts", format: "iife" as const },
    { entry: "src/extension/background.ts", format: "esm" as const },
    { entry: "src/extension/popup/popup.ts", format: "iife" as const },
    { entry: "src/extension/options/options.ts", format: "iife" as const },
  ];

  for (const { entry, format } of entries) {
    const result = await Bun.build({
      ...shared,
      entrypoints: [join(ROOT, entry)],
      format,
      naming: "[name].js",
    });
    if (!result.success) {
      for (const log of result.logs) console.error(log);
      throw new Error(`Build failed for ${entry}`);
    }
  }

  await Promise.all(
    STATIC_FILES.map(async ([from, to]) => {
      const destination = join(DIST, to);
      await mkdir(dirname(destination), { recursive: true });
      await cp(join(ROOT, from), destination);
    }),
  );

  const size = await totalSize(DIST);
  const kib = (size / 1024).toFixed(1);
  console.log(`unSlop built → ${DIST} (${kib} KiB)`);

  if (size > 180 * 1024) {
    throw new Error(`Bundle budget exceeded: ${kib} KiB > 180 KiB`);
  }
}

await buildOnce();

if (watch) {
  console.log("Watching src/ for changes. Ctrl+C to stop.");
  let pending = false;
  const watcher = watchFiles(join(ROOT, "src"), { recursive: true }, () => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      void buildOnce().catch((error: unknown) => {
        console.error(error);
      });
    }, 150);
  });
  process.on("SIGINT", () => {
    watcher.close();
    process.exit(0);
  });
}
