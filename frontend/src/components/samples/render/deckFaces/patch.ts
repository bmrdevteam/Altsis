/** 조각보: 크기가 다른 천 조각이 맞물리고, 이은 자리마다 땀이 보인다. 제목도 칸도 천 한 조각이다 */
import { split, stack, styleOf, TArea, twoDigits } from "../deckKit";
import { pen, pens } from "../deckPen";
import { rect, TPart, words } from "../deckShapes";
import { digit, pageNumber, saidSize, TDeckFace } from "./face";

type TCloth = [x: number, y: number, w: number, h: number, fill: string];
/** 글을 놓는 옅은 천 */
const PALE = ["#fbe7b2", "#f7d9d8", "#dbe8d2", "#e5dcec"];
const GAP = 10;

/** 조각마다 가장자리 안쪽을 땀으로 두른다 */
const seams = (cloths: TArea[], line: string): TPart[] =>
  pens(cloths.map(({ x, y, w, h }) => `R${x + 7} ${y + 7} ${w - 14} ${h - 14}`), { line, width: 2, dash: "dash" });
/** 같은 빛깔의 조각은 그림 하나로 묶는다 */
const quilt = (cloths: TCloth[]): TPart[] => [
  ...Array.from(new Set(cloths.map(([, , , , fill]) => fill))).map((color) => pen(cloths.filter(([, , , , fill]) => fill === color).map(([x, y, w, h]) => `R${x} ${y} ${w} ${h}`).join(""), { fill: color })),
  ...seams(cloths.map(([x, y, w, h]) => ({ x, y, w, h })), "#ffffff"),
];

export const patch: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    const [yellow, red, green, violet] = look.art;
    const blue = look.deep;
    const pink = "#e9a5a0";
    const cloths: TCloth[] = [
      [840, 10, 140, 190, yellow], [990, 10, 150, 110, blue], [1150, 10, 120, 170, red],
      [990, 130, 150, 70, green], [840, 210, 220, 120, red], [1070, 210, 70, 200, violet], [1150, 190, 120, 140, yellow],
      [840, 340, 100, 180, green], [950, 340, 110, 110, blue], [1150, 340, 120, 180, blue], [950, 460, 110, 60, yellow], [1070, 420, 70, 100, pink],
      [10, 590, 170, 120, violet], [190, 590, 110, 120, yellow], [310, 590, 210, 120, green], [530, 590, 120, 120, red], [660, 590, 170, 120, blue],
      [840, 530, 220, 180, violet], [1070, 530, 200, 80, green], [1070, 620, 90, 90, red], [1170, 620, 100, 90, yellow],
    ];
    return {
      background: look.cover,
      elements: [
        ...quilt(cloths),
        rect(10, 10, 820, 570, "#ffffff"),
        ...seams([{ x: 10, y: 10, w: 820, h: 570 }], look.line),
        words(kicker, 72, 70, 690, 44, type.title(22, look.main, { valign: "middle" })),
        words(title, 72, 128, 710, 240, type.title(56, look.ink, { valign: "middle", spacing: 112 })),
        pen("M72 390H150", { line: look.spark, width: 8 }),
        words(sub, 72, 416, 690, 56, type.text(21, look.dim, { valign: "middle" })),
        words(foot, 72, 498, 690, 40, type.text(18, look.dim, { valign: "middle" })),
      ],
    };
  },
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    const colors = [...look.art, look.deep];
    // 가장자리를 두른 조각들. 위아래의 빛깔은 한 칸씩 어긋난다
    const across = [0.18, 0.12, 0.22, 0.14, 0.2, 0.14];
    const edge = (y: number, shift: number): TCloth[] => {
      let left = GAP;
      return across.map((share, i): TCloth => {
        const wide = (w - GAP * 7) * share;
        const cloth: TCloth = [left, y, wide, 90, colors[(i * 2 + shift) % 5]];
        left += wide + GAP;
        return cloth;
      });
    };
    const side = (x: number, shift: number) => stack({ x, y: 110, w: 90, h: 500 }, 3, GAP).map(({ y, h }, i): TCloth => [x, y, 90, h, colors[(i + shift) % 5]]);
    return {
      background: look.cover,
      elements: [
        ...quilt([...edge(GAP, 0), ...edge(620, 3), ...side(GAP, 1), ...side(w - 100, 4)]),
        rect(110, 110, w - 220, 500, "#ffffff"),
        ...seams([{ x: 110, y: 110, w: w - 220, h: 500 }], look.line),
        words(kicker, 160, 156, w - 320, 44, type.title(22, look.main, { align: "center", valign: "middle" })),
        words(title, 146, 210, w - 292, 216, type.title(saidSize(title, 48), look.ink, { align: "center", valign: "middle", spacing: 122 })),
        words(text, 170, 446, w - 340, 110, type.text(21, look.dim, { align: "center" })),
      ],
    };
  },
  stage: (look, title, page, { w }) => {
    const [yellow, red, green] = look.art;
    return {
      background: look.cover,
      elements: [
        ...quilt([[w - 286, 10, 90, 118, green], [w - 186, 10, 176, 54, red], [w - 186, 74, 78, 54, look.deep]]),
        rect(w - 98, 74, 88, 54, yellow),
        pageNumber(look, twoDigits(page), w - 90, 85, look.ink, "center"),
        rect(10, 10, w - 306, 118, "#ffffff"),
        ...seams([{ x: 10, y: 10, w: w - 306, h: 118 }], look.line),
        words(title, 50, 32, w - 390, 74, styleOf(look).title(36, look.ink, { valign: "middle" })),
      ],
      area: { x: 10, y: 138, w: w - 20, h: 572 },
    };
  },
  card: (look, { x, y, w, h }, at) => ({
    parts: [rect(x, y, w, h, PALE[at % 4]), ...seams([{ x: x, y: y, w: w, h: h }], look.line)],
    ink: look.ink,
    dim: look.ink,
    accent: look.main,
  }),
  badge: (look, [x, y], at) => [rect(x - 26, y - 26, 52, 52, look.main), digit(look, [x, y], at, look.on)],
  row: () => [],
  trail: () => [],
  head: (look) => ({ fill: look.main, color: look.on }),
  under: (look, { x, y, w, h }) => [rect(x, y, w, h, "#ffffff")],
  bodies: {
    agenda: ({ items }, look, area) => {
      const type = styleOf(look);
      const colors = [look.deep, look.art[1], look.art[2], look.art[3]];
      const lines = stack(area, items.length, GAP);
      return [
        ...lines.flatMap(({ x, y, w, h }, i) => [
          rect(x, y, 118, h, colors[i % 4]),
          rect(x + 128, y, w - 128, h, i % 2 ? PALE[0] : "#ffffff"),
          words(String(i + 1), x + 9, y + 6, 100, h - 12, type.title(30, i % 4 === 2 ? look.ink : look.on, { align: "center", valign: "middle" })),
          words(items[i].title, x + 162, y + 8, items[i].text ? 262 : w - 190, h - 16, type.title(24, look.ink, { valign: "middle" })),
          words(items[i].text, x + 444, y + 8, w - 472, h - 16, type.text(20, look.dim, { valign: "middle" })),
        ]),
        ...seams(lines.flatMap(({ x, y, w, h }) => [{ x, y, w: 118, h }, { x: x + 128, y, w: w - 128, h }]), look.line),
      ];
    },
    // 한 칸 건너 높이를 달리해 조각이 맞물린다
    steps: ({ items }, look, area) => {
      const type = styleOf(look);
      const colors = [look.art[0], look.art[2], "#e9a5a0", look.art[0]];
      return split(area, items.length, GAP).flatMap(({ x, y, w, h }, i) => {
        const head = i % 2 ? 190 : 130;
        return [
          rect(x, y, w, head, colors[i % 4]),
          rect(x, y + head + GAP, w, h - head - GAP, "#ffffff"),
          ...seams([{ x: x, y: y, w: w, h: head }, { x: x, y: y + head + GAP, w: w, h: h - head - GAP }], look.line),
          words(String(i + 1), x + 24, y + 16, 100, head - 32, type.title(44, look.ink, { valign: "middle", spacing: 90 })),
          words(items[i].title, x + 24, y + head + 32, w - 44, 56, type.title(26, look.ink, { valign: "middle" })),
          words(items[i].text, x + 24, y + head + 96, w - 44, h - head - 124, type.text(20, look.dim, { spacing: 140 })),
        ];
      });
    },
  },
};
