import { describe, expect, it } from "vitest";
import { DEFAULT_COLOR, luminance, normalizeColor, themeVariables } from "../src/lib/theme";

describe("사이트 대표 색상", () => {
  it("6자리 HEX만 허용하며 CSS를 주입할 수 없다", () => {
    expect(normalizeColor(" #1A53FF ")).toBe(DEFAULT_COLOR);
    for (const value of [null, 123, "red", "#fff", "#12345g", "#000000; color:red"])
      expect(normalizeColor(value)).toBeNull();
    expect(themeVariables("invalid")).toEqual(themeVariables(DEFAULT_COLOR));
  });
  it("밝은 색과 어두운 색 모두 버튼과 강조 글자의 대비를 유지한다", () => {
    for (const color of [DEFAULT_COLOR, "#ffffff", "#000000", "#ffff00", "#00ff00", "#777777", "#ff0000"] ) {
      const vars = themeVariables(color);
      expect(vars["--brand"]).toBe(color);
      const a = luminance(color), b = luminance(vars["--brand-on"]);
      expect((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toBeGreaterThanOrEqual(4.5);
      for (const [bg, fg] of [["--brand-hover", "--brand-hover-on"], ["--brand-end", "--brand-on"]]) {
        const x = luminance(vars[bg as `--${string}`]), y = luminance(vars[fg as `--${string}`]);
        expect((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toBeGreaterThanOrEqual(4.5);
      }
      expect(1.05 / (luminance(vars["--accent"]) + .05)).toBeGreaterThanOrEqual(4.5);
      expect((luminance(vars["--accent-soft"]) + .05) / (luminance(vars["--accent"]) + .05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
