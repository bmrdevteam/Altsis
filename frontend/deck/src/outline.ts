import type { Deck } from "./session";

/** 글로 새 발표를 만들 때의 쪽(src/components/deck/outline.ts가 나눈다) */
export type TOutlinePage = {
  cover?: boolean;
  title: string;
  lines: { text: string; level?: number; bold?: boolean }[];
  table?: string[][];
  picture?: TOutlinePicture;
};
type TOutlinePicture = { bytes: Uint8Array; ext: string; width: number; height: number };

const ROW_HEIGHT = 48;
/** 제목 아래, 본문이 놓이는 자리의 위 끝(px) */
const BODY_TOP = 190;

/** 글이 있으면 그림을 오른쪽 칸에, 없으면 제목 아래에 크게 놓는다 */
const layoutOf = ({ table, picture, lines }: TOutlinePage) =>
  table || (picture && !lines.length) ? "titleOnly" : picture ? "twoContent" : "titleContent";

const placePicture = (deck: Deck, slide: number, { bytes, ext, width, height }: TOutlinePicture, el?: string) => {
  const { widthPx, heightPx, nodes } = deck.slides[slide]!;
  const box = nodes.find(({ sourceId }) => sourceId === el)?.box ?? {
    x: widthPx * 0.07,
    y: BODY_TOP,
    w: widthPx * 0.86,
    h: heightPx - BODY_TOP - 40,
  };
  const fit = Math.min(box.w / width, box.h / height);
  const [w, h] = [width * fit, height * fit];
  const { emu } = deck;
  deck.run([
    ...(el ? [{ op: "deleteElement", target: { slide, el } }] : []),
    {
      op: "addPicture",
      target: { slide },
      bytes,
      ext,
      offset: { x: emu(box.x + (box.w - w) / 2), y: emu(el ? box.y : box.y + (box.h - h) / 2), cx: emu(w), cy: emu(h) },
    },
  ]);
};

/** 새 발표(제목 쪽 하나)에 쪽을 채운다 */
export const fillDeck = (deck: Deck, pages: TOutlinePage[]) => {
  pages.forEach((page, index) => {
    const { cover, title, lines, table, picture } = page;
    const slide = deck.slides.length - 1 + (index ? 1 : 0);
    if (index) deck.addPage(slide - 1, layoutOf(page));
    else if (!cover) {
      deck.addPage(0, layoutOf(page));
      deck.run([{ op: "deleteSlide", target: { slide: 0 } }]);
    }
    const [head, body, side] = deck.slides[slide]!.nodes;
    const write = (el: string | undefined, paragraphs: object[]) => el && deck.run([{ op: "setText", target: { slide, el }, paragraphs }]);
    if (title) write(head?.sourceId, [{ runs: [{ text: title }] }]);
    if (lines.length)
      write(
        body?.sourceId,
        lines.map(({ text, level, bold }) => ({ runs: [{ text, ...(bold && { bold }) }], ...(level && { level }) })),
      );
    if (picture) placePicture(deck, slide, picture, lines.length ? side?.sourceId : undefined);
    if (!table?.[0]) return;
    const { widthPx } = deck.slides[slide]!;
    const { emu } = deck;
    const size = { rows: table.length, cols: table[0].length };
    const [el] =
      deck.run([
        {
          op: "addTable",
          target: { slide },
          ...size,
          offset: { x: emu(widthPx * 0.07), y: emu(BODY_TOP), cx: emu(widthPx * 0.86), cy: emu(ROW_HEIGHT * size.rows) },
        },
      ]) ?? [];
    const cells = table.flatMap((row, r) =>
      row.map((text, col) => ({ op: "setTableCell", target: { slide, el }, row: r, col, paragraphs: [{ runs: [{ text }] }] })),
    );
    if (el) deck.run(cells.filter(({ paragraphs }) => paragraphs[0]!.runs[0]!.text));
  });
};
