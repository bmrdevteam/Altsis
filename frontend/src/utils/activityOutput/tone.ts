/**
 * 「출력」의 색. 「이름 | 값」 표의 이름 칸에 입힌 색을 그 문서의 색으로 본다: 표의 선, 소제목, 결재란이 그 색을 따른다.
 * 그래서 이름 칸의 색만 바꾸면 문서 전체가 함께 바뀐다. 이름 칸에 테두리 색이 없으면 꾸미지 않은 문서다(검은 선).
 */
import type { CSSProperties } from "react";
import { isSafeColor } from "components/markdown/tableCellAttributes";

const NAME_CELL = /<th\b([^>]*)>([\s\S]*?)<\/th>/g;
const styleOf = (attributes: string) => /style="([^"]*)"/.exec(attributes)?.[1] ?? "";
const valueOf = (css: string, name: string) => new RegExp(`(?:^|;)\\s*${name}:\\s*([^;"]+)`).exec(css)?.[1].trim();

/** 종이에 줄 CSS 변수. 꾸미지 않은 문서면 null */
export const paperTone = (content: string): CSSProperties | null => {
  for (const [, attributes, inside] of Array.from(content.matchAll(NAME_CELL))) {
    const css = styleOf(attributes);
    const [line, soft] = [valueOf(css, "border-color"), valueOf(css, "background-color")];
    const main = valueOf(styleOf(/<span\b([^>]*)>/.exec(inside)?.[1] ?? ""), "color");
    if ([line, soft, main].every(isSafeColor)) return { "--tone": main, "--tone-line": line, "--tone-soft": soft } as CSSProperties;
  }
  return null;
};
