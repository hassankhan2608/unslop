import { analyze } from "../src/core";

const SAMPLE =
  "In today’s fast-paced world, we must delve into the rich tapestry of ideas " +
  "and leverage robust solutions to unlock seamless experiences. It is not " +
  "just a tool, it is a mindset, and it is important to note that the " +
  "landscape continues to evolve.";
const TOKENS = SAMPLE.split(/\s+/);
const WARMUP_RUNS = 5;
const MEASURED_RUNS = 20;

function sampleOf(words: number): string {
  return Array.from(
    { length: words },
    (_, index) => TOKENS[index % TOKENS.length],
  ).join(" ");
}

function measure(words: number): void {
  const text = sampleOf(words);
  for (let index = 0; index < WARMUP_RUNS; index += 1) analyze(text);

  const started = performance.now();
  let analysis = analyze(text);
  for (let index = 1; index < MEASURED_RUNS; index += 1) {
    analysis = analyze(text);
  }
  const milliseconds = (performance.now() - started) / MEASURED_RUNS;
  const kib = new TextEncoder().encode(text).length / 1024;

  console.log(
    `${analysis.stats.words} words / ${kib.toFixed(1)} KiB: ` +
      `${milliseconds.toFixed(1)} ms per analysis, ${analysis.issues.length} issues`,
  );
}

for (const words of [450, 7_500]) measure(words);
