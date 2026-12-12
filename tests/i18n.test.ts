import { describe, expect, it } from "vitest";
import { translate } from "@/lib/i18n";
import chinese from "@/lib/zh-CN.json";
import { PRESETS } from "@/lib/presets";
import { COLORS } from "@/lib/colors";

describe("English and Chinese interface copy", () => {
  it("keeps English and unknown user content intact", () => {
    expect(translate("en", "Select {0}", { 0: "Bubblegum" })).toBe(
      "Select Bubblegum",
    );
    expect(translate("zh-CN", "Anna's special frog 🐸")).toBe(
      "Anna's special frog 🐸",
    );
    expect(translate("zh-CN", "constructor {toString}")).toBe(
      "constructor {toString}",
    );
    expect(translate("zh-CN", "Export {0}", { 0: "$& {name}" })).toBe(
      "导出$& {name}",
    );
  });
  it("preserves every interpolation in translated sentences", () => {
    const tokens = (value: string) =>
      [...value.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    for (const [english, translated] of Object.entries(chinese)) {
      expect(translated.trim(), english).not.toBe("");
      expect(tokens(translated), english).toEqual(tokens(english));
    }
  });
  it("translates the complete built-in template and colour catalog", () => {
    const terms = [
      ...COLORS.map((c) => c.name),
      ...PRESETS.flatMap((p) => [
        p.name,
        p.description,
        p.category,
        p.difficulty,
      ]),
    ];
    for (const term of terms)
      expect(translate("zh-CN", term), term).not.toBe(term);
  });
});
