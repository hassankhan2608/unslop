import { describe, expect, test } from "bun:test";
import {
  countSentences,
  maskNoise,
  matchCase,
  normaliseKey,
  tokenise,
} from "../src/core/text";

describe("maskNoise", () => {
  test("preserves length and offsets", () => {
    const text = "A https://example.com/a `delve` and hello@example.com.";
    const masked = maskNoise(text);
    expect(masked).toHaveLength(text.length);
    expect(masked).not.toContain("delve");
    expect(masked).not.toContain("example.com");
    expect(masked.endsWith(".")).toBe(true);
  });

  test("masks fenced blocks across lines", () => {
    const text = "before\n```\nconst x = 1;\n```\nafter";
    const masked = maskNoise(text);
    expect(masked).toHaveLength(text.length);
    expect(masked).not.toContain("const x");
    expect(masked).toContain("before");
    expect(masked).toContain("after");
  });
});

describe("tokenise", () => {
  test("keeps original offsets for contractions and hyphenates", () => {
    const text = "It's end-to-end.";
    const tokens = tokenise(text);
    expect(tokens.map((token) => token.key)).toEqual([
      "it's",
      "end to end",
    ]);
    expect(text.slice(tokens[0]!.start, tokens[0]!.end)).toBe("It's");
    expect(text.slice(tokens[1]!.start, tokens[1]!.end)).toBe("end-to-end");
  });

  test("normalises punctuation in phrase keys", () => {
    expect(normaliseKey("It’s important to note!")).toBe(
      "it's important to note",
    );
    expect(normaliseKey("  end--to--end ")).toBe("end to end");
  });
});

describe("matchCase", () => {
  test("follows the original casing", () => {
    expect(matchCase("dig", "Delve")).toBe("Dig");
    expect(matchCase("Let's start", "let's dive in")).toBe("let's start");
    expect(matchCase("dig", "1delve")).toBe("dig");
  });

  test("leaves deletions alone", () => {
    expect(matchCase("", "Delve")).toBe("");
  });
});

test("countSentences counts terminal punctuation", () => {
  expect(countSentences("")).toBe(0);
  expect(countSentences("One")).toBe(1);
  expect(countSentences("One. Two! Three?")).toBe(3);
});
