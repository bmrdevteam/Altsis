import type { Slide, SlideElement } from "@genoffice/pptx-engine";

type TBody = { paragraphs?: { runs?: { text?: string }[]; level?: number }[] };
type TAny = { type: string; placeholder?: string; text?: TBody; children?: SlideElement[]; rows?: { text?: TBody }[][] };

const linesOf = (body?: TBody) =>
  (body?.paragraphs ?? [])
    .map(({ runs, level = 0 }) => ({
      level,
      text: (runs ?? [])
        .map(({ text }) => text ?? "")
        .join("")
        .replace(/\s+/g, " ")
        .trim(),
    }))
    .filter(({ text }) => text);
const joined = (body?: TBody) =>
  linesOf(body)
    .map(({ text }) => text)
    .join(" ");

/** 요소 하나의 글을 마크다운 덩이로 */
const blocksOf = (element: SlideElement): string[] => {
  const { placeholder, text, children, rows } = element as unknown as TAny;
  if (children) return children.flatMap(blocksOf);
  if (rows) {
    const cells = rows.map((row) => row.map((cell) => joined(cell.text).replace(/\|/g, "\\|")));
    if (!cells.flat().some(Boolean)) return [];
    const [head = [], ...rest] = cells.map((row) => `| ${row.join(" | ")} |`);
    return [[head, `|${" --- |".repeat(cells[0]!.length)}`, ...rest].join("\n")];
  }
  const lines = linesOf(text);
  if (!lines.length) return [];
  if (placeholder === "title" || placeholder === "ctrTitle") return [`${placeholder === "title" ? "##" : "#"} ${joined(text)}`];
  if (placeholder === "body") return [lines.map((line) => `${"  ".repeat(line.level)}- ${line.text}`).join("\n")];
  return lines.map((line) => line.text);
};

/** 한 쪽에 쓰인 글. 위에 있는 것부터 */
export const slideText = (slide: Slide): string =>
  [...slide.elements]
    .sort((a, b) => a.transform.offset.y - b.transform.offset.y || a.transform.offset.x - b.transform.offset.x)
    .flatMap(blocksOf)
    .join("\n\n");
