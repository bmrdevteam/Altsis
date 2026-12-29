import { normalizeCssColor } from "./cssColor";

describe("normalizeCssColor", () => {
  test("빈 값은 null이다", () => {
    expect(normalizeCssColor("")).toBeNull();
    expect(normalizeCssColor("   ")).toBeNull();
    expect(normalizeCssColor(null)).toBeNull();
    expect(normalizeCssColor(undefined)).toBeNull();
  });

  test("불투명한 rgb()는 #rrggbb로 되돌린다", () => {
    expect(normalizeCssColor("rgb(255, 236, 153)")).toBe("#ffec99");
    expect(normalizeCssColor("rgb(224,49,49)")).toBe("#e03131");
    expect(normalizeCssColor("rgba(0, 0, 0, 1)")).toBe("#000000");
  });

  test("그 밖의 표기는 그대로 둔다", () => {
    expect(normalizeCssColor("#e03131")).toBe("#e03131");
    expect(normalizeCssColor("red")).toBe("red");
    expect(normalizeCssColor("rgba(0, 0, 0, 0.5)")).toBe("rgba(0, 0, 0, 0.5)");
    expect(normalizeCssColor("var(--primary-color)")).toBe("var(--primary-color)");
  });

  test("범위를 벗어난 숫자는 바꾸지 않는다", () => {
    expect(normalizeCssColor("rgb(300, 0, 0)")).toBe("rgb(300, 0, 0)");
  });
});
