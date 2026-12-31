import type { Slide, SlideElement } from "@genoffice/pptx-engine";

type TBody = { paragraphs?: { runs?: { text?: string; fontSize?: number }[]; level?: number }[] };
type TAny = {
  type: string;
  mediaRef?: string;
  media?: unknown;
  placeholder?: string;
  text?: TBody;
  children?: SlideElement[];
  rows?: { text?: TBody }[][];
};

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

/** 그림 파일의 이름을 화면에서 쓸 주소로 */
type TMediaUrl = (name: string) => string | undefined;

/** 요소 하나의 글을 마크다운 덩이로 */
const blocksOf = (element: SlideElement, urlOf?: TMediaUrl): string[] => {
  const { type, mediaRef, media, placeholder, text, children, rows } = element as unknown as TAny;
  if (children) return children.flatMap((child) => blocksOf(child, urlOf));
  if (type === "picture") {
    const url = mediaRef && !media && urlOf?.(mediaRef);
    return url ? [`![](${url})`] : [];
  }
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

/** 한 쪽에 쓰인 글. 위에 있는 것부터. urlOf를 주면 그림도 그 자리에 놓는다. */
export const slideText = (slide: Slide, urlOf?: TMediaUrl): string =>
  [...slide.elements]
    .sort((a, b) => a.transform.offset.y - b.transform.offset.y || a.transform.offset.x - b.transform.offset.x)
    .flatMap((element) => blocksOf(element, urlOf))
    .join("\n\n");

const flat = (elements: readonly SlideElement[]): TAny[] =>
  elements.flatMap((element) => {
    const one = element as unknown as TAny;
    return one.children ? flat(one.children) : [one];
  });
const sizeOf = ({ text }: TAny) => Math.max(0, ...(text?.paragraphs ?? []).flatMap(({ runs }) => (runs ?? []).filter((run) => run.text?.trim()).map(({ fontSize }) => fontSize ?? 0)));

/** 쪽의 제목. 제목 자리에 쓴 글이 없으면 가장 큰 글이다(꾸민 쪽은 제목도 보통 글 상자다). */
export const slideTitle = (slide: Slide): string => {
  const written = flat(slide.elements).filter(({ text }) => joined(text));
  const titled = written.find(({ placeholder }) => placeholder === "title" || placeholder === "ctrTitle");
  const biggest = written.reduce<TAny | undefined>((best, one) => (best && sizeOf(best) >= sizeOf(one) ? best : one), undefined);
  return joined((titled ?? biggest)?.text);
};
