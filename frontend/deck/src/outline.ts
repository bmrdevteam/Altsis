import type { Deck } from "./session";

/** 글로 새 발표를 만들 때의 쪽(src/components/deck/outline.ts가 나눈다) */
export type TOutlinePage = {
  cover?: boolean;
  title: string;
  lines: { text: string; level?: number; bold?: boolean }[];
  table?: string[][];
};

const ROW_HEIGHT = 48;

/** 새 발표(제목 쪽 하나)에 쪽을 채운다 */
export const fillDeck = (deck: Deck, pages: TOutlinePage[]) => {
  pages.forEach(({ cover, title, lines, table }, index) => {
    const slide = deck.slides.length - 1 + (index ? 1 : 0);
    if (index) deck.addPage(slide - 1, table ? "titleOnly" : "titleContent");
    else if (!cover) {
      deck.addPage(0, table ? "titleOnly" : "titleContent");
      deck.run([{ op: "deleteSlide", target: { slide: 0 } }]);
    }
    const [head, body] = deck.slides[slide]!.nodes;
    const write = (el: string | undefined, paragraphs: object[]) => el && deck.run([{ op: "setText", target: { slide, el }, paragraphs }]);
    if (title) write(head?.sourceId, [{ runs: [{ text: title }] }]);
    if (lines.length)
      write(
        body?.sourceId,
        lines.map(({ text, level, bold }) => ({ runs: [{ text, ...(bold && { bold }) }], ...(level && { level }) })),
      );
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
          offset: { x: emu(widthPx * 0.07), y: emu(190), cx: emu(widthPx * 0.86), cy: emu(ROW_HEIGHT * size.rows) },
        },
      ]) ?? [];
    const cells = table.flatMap((row, r) =>
      row.map((text, col) => ({ op: "setTableCell", target: { slide, el }, row: r, col, paragraphs: [{ runs: [{ text }] }] })),
    );
    if (el) deck.run(cells.filter(({ paragraphs }) => paragraphs[0]!.runs[0]!.text));
  });
};
