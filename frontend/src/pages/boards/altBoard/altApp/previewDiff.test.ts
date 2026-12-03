import { diffHtmlSelectors } from "./previewDiff";

describe("preview diff", () => {
  const base = `<!DOCTYPE html><html><body><main><h1>제목</h1><form><label>이름<input /></label></form><section><p>목록</p></section></main></body></html>`;

  test("새로 생긴 맨 아래 요소만 고른다", () => {
    const next = base.replace("</main>", "<label class=\"check\"><input type=\"checkbox\" /> 확인했습니다</label></main>");
    const selectors = diffHtmlSelectors(base, next);
    expect(selectors.some((selector) => selector.includes("label"))).toBe(true);
    expect(selectors.some((selector) => selector.includes("input"))).toBe(true);
    expect(selectors.some((selector) => selector.endsWith("main:nth-of-type(1)"))).toBe(false);
  });

  test("스타일만 바뀌면 본문 전체를 가리킨다", () => {
    const previous = `<html><head><style>:root{--accent:#111}</style></head><body><main><h1>제목</h1></main></body></html>`;
    const next = previous.replace("#111", "#15803d");
    expect(diffHtmlSelectors(previous, next)).toEqual(["main", "body"]);
  });
});
