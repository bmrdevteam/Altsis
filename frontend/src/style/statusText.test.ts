import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { contrastRatio, hexToRgb, mix, toHex } from "utils/colorMath";

const SRC = join(__dirname, "..");
const scss = readFileSync(join(__dirname, "variables.scss"), "utf8");

/** 그 테마에 바로 적힌 변수. 적지 않은 것은 기본(밝은) 테마의 것을 쓴다 */
const varsOf = (selector: string) => {
  const block = scss.slice(scss.indexOf(`${selector} {`)).split("\n}")[0];
  return Object.fromEntries(
    Array.from(block.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm), (m) => [m[1], m[2]] as const).reverse()
  );
};

/** 바탕(page) 위에 칠한 색을 #rrggbb로 */
const painted = (value: string, page: string) => {
  if (value.startsWith("#")) return toHex(hexToRgb(value));
  const [r, g, b, alpha = 1] = value.match(/[\d.]+/g)!.map(Number);
  return toHex(mix(page, toHex([r, g, b]), alpha));
};

const THEMES = [
  ":root",
  ...["dark", "high-contrast", "sepia", "warm"].map((name) => `:root[data-theme="${name}"]`),
];

describe("상태 글자색은 연한 바탕에서도 읽힌다 (WCAG AA)", () => {
  it.each(THEMES)("%s", (selector) => {
    const vars = varsOf(selector);
    const pages = ["--background-color", "--component-color"].map((name) => painted(vars[name], "#ffffff"));
    for (const kind of ["success", "info", "warning", "error"]) {
      const ink = vars[`--status-${kind}-text`];
      const grounds = [...pages, ...pages.map((page) => painted(vars[`--status-${kind}-bg`], page))];
      for (const ground of grounds) expect(contrastRatio(ink, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

it("상태 색을 글자에 바로 쓰지 않는다(--status-*-text를 쓴다)", () => {
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" });
  const found = [
    ...files
      .filter((name) => name.endsWith(".scss"))
      .flatMap((name) =>
        readFileSync(join(SRC, name), "utf8")
          .split("}")
          // 별점의 별은 글자가 아니라 그림이다
          .filter((rule) => /(^|[\s;{])color:\s*var\(--status-(success|info|warning|error)[,)]/.test(rule) && !rule.includes(".ratingStar"))
          .map(() => name)
      ),
    ...files
      .filter((name) => name.endsWith(".tsx") && !name.includes(".test."))
      .filter((name) => /\bcolor:[^,}\n]*"var\(--status-(success|info|warning|error)\)"/.test(readFileSync(join(SRC, name), "utf8"))),
  ];
  expect(found).toEqual([]);
});
