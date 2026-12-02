import { describe, expect, test } from "bun:test";
import { analyze } from "../src/core/detector";

describe("analyze", () => {
  test("finds a signature phrase with an exact range", () => {
    const text = "We need to delve into the data.";
    const result = analyze(text);
    const issue = result.issues.find((item) => item.ruleId === "phrase:delve");

    expect(issue).toBeDefined();
    expect(issue?.text).toBe("delve");
    expect(text.slice(issue?.start, issue?.end)).toBe("delve");
    expect(issue?.suggestions[0]).toBe("dig");
  });

  test("is case-insensitive", () => {
    const result = analyze("Delve into the data.");
    expect(result.issues.some((issue) => issue.ruleId === "phrase:delve")).toBe(
      true,
    );
  });

  test("does not match a longer word containing a rule", () => {
    const result = analyze("The delved archive is old.");
    expect(result.issues.some((issue) => issue.ruleId === "phrase:delve")).toBe(
      false,
    );
  });

  test("ignores urls, emails and inline code", () => {
    const text =
      "https://delve.example.com hello@delve.dev `delve` and `leverage`";
    const result = analyze(text);
    expect(result.issues).toEqual([]);
  });

  test("ignores fenced code blocks", () => {
    const text = "Before.\n```\ndelve\nleverage\n```\nAfter.";
    const result = analyze(text);
    expect(result.issues).toEqual([]);
  });

  test("keeps the longest phrase when ranges overlap", () => {
    const text = "It's important to note that the data is old.";
    const result = analyze(text);
    const matches = result.issues.filter((issue) =>
      text.slice(issue.start, issue.end).toLowerCase().includes("important"),
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]?.text.toLowerCase()).toBe("it's important to note");
  });

  test("finds structural patterns", () => {
    const text = "In today's fast-paced world, shipping is everything.";
    const result = analyze(text);
    const issue = result.issues.find(
      (item) => item.ruleId === "pattern:today-world",
    );
    expect(issue).toBeDefined();
    expect(issue?.suggestions).toEqual(["today"]);
  });

  test("matches structural patterns with curly apostrophes", () => {
    const text = "In today’s fast-paced world, shipping is everything.";
    const result = analyze(text);
    const issue = result.issues.find(
      (item) => item.ruleId === "pattern:today-world",
    );
    expect(issue).toBeDefined();
    expect(text.slice(issue?.start, issue?.end)).toBe(
      "In today’s fast-paced world",
    );
  });

  test("flags em-dash overuse at document level", () => {
    const text =
      "One — two — three — four — five — six — seven — eight — nine — ten — eleven — twelve.";
    const result = analyze(text);
    expect(
      result.issues.some((issue) => issue.ruleId === "format:em-dash-overuse"),
    ).toBe(true);
  });

  test("does not count em dashes inside urls or inline code", () => {
    const text = "https://example.com/a—b—c—d and `x—y—z`";
    const result = analyze(text);
    expect(
      result.issues.some((issue) => issue.ruleId === "format:em-dash-overuse"),
    ).toBe(false);
  });

  test("scores a rewritten text lower than the slop original", () => {
    const slop =
      "In today's fast-paced world, we must delve into the multifaceted landscape and leverage robust best practices to move the needle.";
    const clean =
      "Today we should examine the data and use reliable methods that make a difference.";
    expect(analyze(slop).score).toBeGreaterThan(analyze(clean).score);
  });

  test("returns an empty analysis for whitespace", () => {
    const result = analyze("   \n\t ");
    expect(result.issues).toEqual([]);
    expect(result.score).toBe(0);
    expect(result.stats.words).toBe(0);
  });

  test("respects the minimum severity", () => {
    const text = "The landscape is changing.";
    const all = analyze(text, { minSeverity: "moderate" });
    const strongOnly = analyze(text, { minSeverity: "strong" });
    expect(all.issues.length).toBeGreaterThan(0);
    expect(strongOnly.issues).toEqual([]);
  });
});

describe("suppression", () => {
  test("ignores a rule by id", () => {
    const result = analyze("We delve into the data.", {
      ignoredRules: ["phrase:delve"],
    });
    expect(result.issues.some((issue) => issue.ruleId === "phrase:delve")).toBe(
      false,
    );
  });

  test("suppresses custom words case-insensitively", () => {
    const result = analyze("We Delve into the data.", {
      customWords: ["delve"],
    });
    expect(result.issues).toEqual([]);
  });

  test("keeps other rules when one is suppressed", () => {
    const result = analyze("We delve into the robust data.", {
      ignoredRules: ["phrase:delve"],
    });
    expect(result.issues.some((issue) => issue.ruleId === "phrase:delve")).toBe(
      false,
    );
    expect(result.issues.some((issue) => issue.ruleId === "phrase:robust")).toBe(
      true,
    );
  });
});

test("suggests a grammatical replacement for a testament to", () => {
  const text = "This is a testament to hard work.";
  const issue = analyze(text).issues.find((item) =>
    item.text.toLowerCase().includes("testament"),
  );
  expect(issue?.suggestions[0]).toBe("is evidence of");
  expect(text.slice(issue?.start, issue?.end).toLowerCase()).toBe(
    "is a testament to",
  );
});
