import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Confidence, PhraseEntry } from "../src/core/types";

interface CorpusEntry {
  term: string;
  category_key: string;
  confidence: Confidence;
  strength_score: number;
}

const ROOT = join(import.meta.dir, "..");
const SOURCE = join(ROOT, "data", "ai-cliches-corpus.json");
const OUTPUT = join(ROOT, "src", "core", "data", "phrases.json");
const CHECK = process.argv.includes("--check");

/**
 * The detector needs literal terms, not category descriptions. Keep the two
 * prose categories and drop template entries such as "Happy [verb]-ing!".
 */
const KEPT_CATEGORIES = new Set(["words_and_phrases", "channel_and_assistant"]);

const corpus = (await Bun.file(SOURCE).json()) as { entries: CorpusEntry[] };
const entries: PhraseEntry[] = corpus.entries
  .filter(
    (entry) =>
      KEPT_CATEGORIES.has(entry.category_key) && !/[\[\]]/.test(entry.term),
  )
  .map((entry) => ({
    t: entry.term,
    s: entry.strength_score,
    c: entry.category_key,
    k: entry.confidence,
  }));

const serialized = `${JSON.stringify(entries, null, 2)}\n`;

if (CHECK) {
  const current = await readFile(OUTPUT, "utf8");
  if (current !== serialized) {
    throw new Error("phrases.json is stale; run `bun run corpus`");
  }
  console.log(`phrases.json is current (${entries.length} entries)`);
} else {
  await writeFile(OUTPUT, serialized);
  console.log(`wrote ${OUTPUT} (${entries.length} entries)`);
}
