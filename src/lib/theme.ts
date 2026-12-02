export const DEFAULT_COLOR = "#1a53ff";

export function normalizeColor(value: unknown): string | null {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value.trim())
    ? value.trim().toLowerCase()
    : null;
}

function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function mix(hex: string, target: number, amount: number) {
  return "#" + rgb(hex).map((v) => Math.round(v + (target - v) * amount).toString(16).padStart(2, "0")).join("");
}
export function luminance(hex: string): number {
  return rgb(hex).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
}

export function themeVariables(value: string): Record<`--${string}`, string> {
  const color = normalizeColor(value) ?? DEFAULT_COLOR;
  const hover = mix(color, 0, 0.12);
  const light = luminance(color) > 0.179;
  const soft = mix(color, 255, 0.93);
  // Keep small labels readable on tinted surfaces, even when the brand is very light.
  let accent = color;
  for (let i = 1; (luminance(soft) + 0.05) / (luminance(accent) + 0.05) < 4.5 && i <= 20; i++)
    accent = mix(color, 0, i / 20);
  return {
    "--brand": color,
    "--brand-on": light ? "#000000" : "#ffffff",
    "--brand-hover": hover,
    "--brand-hover-on": luminance(hover) > 0.179 ? "#000000" : "#ffffff",
    "--brand-end": mix(color, light ? 255 : 0, 0.24),
    "--brand-rgb": rgb(color).join(", "),
    "--accent": accent,
    "--accent-hover": mix(accent, 0, 0.12),
    "--accent-soft": soft,
    "--accent-pale": mix(color, 255, 0.85),
    "--accent-mid": mix(color, 255, 0.62),
    "--bg": mix(color, 255, 0.975),
  };
}

export function applyTheme(color: string) {
  for (const [name, value] of Object.entries(themeVariables(color)))
    document.documentElement.style.setProperty(name, value);
}
