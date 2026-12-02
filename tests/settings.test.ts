import { describe, expect, test } from "bun:test";
import {
  DEFAULT_SETTINGS,
  sanitiseSettings,
} from "../src/extension/shared/settings";

describe("sanitiseSettings", () => {
  test("falls back to defaults for non-objects", () => {
    expect(sanitiseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitiseSettings("nope")).toEqual(DEFAULT_SETTINGS);
  });

  test("clamps and rounds the context threshold", () => {
    expect(sanitiseSettings({ contextRepeatThreshold: 0 }).contextRepeatThreshold).toBe(1);
    expect(sanitiseSettings({ contextRepeatThreshold: 99 }).contextRepeatThreshold).toBe(10);
    expect(sanitiseSettings({ contextRepeatThreshold: 2.6 }).contextRepeatThreshold).toBe(3);
  });

  test("rejects an unknown or inherited severity", () => {
    expect(sanitiseSettings({ minSeverity: "critical" }).minSeverity).toBe(
      DEFAULT_SETTINGS.minSeverity,
    );
    expect(sanitiseSettings({ minSeverity: "toString" }).minSeverity).toBe(
      DEFAULT_SETTINGS.minSeverity,
    );
  });

  test("trims, deduplicates and caps string lists", () => {
    const many = Array.from({ length: 350 }, (_, index) => `word-${index}`);
    const settings = sanitiseSettings({
      customWords: ["  Delve  ", "Delve", "", 42, ...many],
    });
    expect(settings.customWords[0]).toBe("Delve");
    expect(settings.customWords).toHaveLength(300);
    expect(new Set(settings.customWords).size).toBe(300);
  });

  test("requires booleans for switches", () => {
    const settings = sanitiseSettings({ enabled: "yes", checkFormatting: 0 });
    expect(settings.enabled).toBe(DEFAULT_SETTINGS.enabled);
    expect(settings.checkFormatting).toBe(DEFAULT_SETTINGS.checkFormatting);
  });
});
