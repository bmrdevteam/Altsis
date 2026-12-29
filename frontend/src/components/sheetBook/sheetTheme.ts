export type TSheetColors = {
  text: string;
  subText: string;
  background: string;
  locked: string;
  header: string;
  line: string;
  invalid: string;
  invalidText: string;
  primary: string;
};

type Rgb = [number, number, number];

/** getComputedStyle이 돌려주는 색 글(rgb(…)·color(srgb …))을 숫자로 */
export const parseCssColor = (value: string): Rgb | null => {
  const numbers = (value.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number);
  if (value.startsWith("color(srgb") && numbers.length >= 3) {
    return numbers.slice(0, 3).map((n) => Math.round(Math.min(1, Math.max(0, n)) * 255)) as Rgb;
  }
  return value.startsWith("rgb") && numbers.length >= 3 ? (numbers.slice(0, 3).map(Math.round) as Rgb) : null;
};

const toHex = (rgb: Rgb) => `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}`;

export const mixHex = (from: string, to: string, ratio: number): string => {
  const read = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [a, b] = [read(from), read(to)];
  return toHex(a.map((n, i) => Math.round(n + (b[i] - n) * ratio)) as Rgb);
};

/** 시트는 캔버스에 그려 CSS 변수를 모른다. 지금 테마의 색을 풀어 넘긴다. */
export const readSheetColors = (host: HTMLElement): TSheetColors => {
  const probe = document.createElement("span");
  probe.style.transition = "none"; // 전역 색 전환 효과(variables.scss)가 걸리면 바뀌는 중의 색을 읽는다
  host.appendChild(probe);
  const read = (css: string, fallback: string) => {
    probe.style.color = "";
    probe.style.color = css;
    const rgb = parseCssColor(window.getComputedStyle(probe).color);
    return rgb ? toHex(rgb) : fallback;
  };
  const background = read("var(--background-color)", "#ffffff");
  const text = read("var(--accent-1)", "#000000");
  const primary = read("var(--primary-color)", "#313775");
  const colors = {
    text,
    subText: read("var(--accent-3)", "#666666"),
    background,
    locked: mixHex(background, text, 0.03),
    header: mixHex(background, text, 0.06),
    line: mixHex(background, text, 0.14),
    invalid: mixHex(background, read("var(--status-error)", "#ff4d4f"), 0.16),
    invalidText: read("var(--status-error)", "#d92d4a"),
    primary,
  };
  probe.remove();
  return colors;
};

/** 엔진 테마의 주 색 단계(50~900). 선택 테두리·입력 칸 색에 쓰인다. */
export const primaryScale = (primary: string): Record<string, string> => {
  const light: [string, number][] = [["50", 0.92], ["100", 0.84], ["200", 0.68], ["300", 0.5], ["400", 0.28], ["500", 0.1]];
  return {
    ...Object.fromEntries(light.map(([step, ratio]) => [step, mixHex(primary, "#ffffff", ratio)])),
    "600": primary,
    "700": mixHex(primary, "#000000", 0.15),
    "800": mixHex(primary, "#000000", 0.3),
    "900": mixHex(primary, "#000000", 0.45),
  };
};

export const isDarkColor = (hex: string): boolean => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 < 128;
};
