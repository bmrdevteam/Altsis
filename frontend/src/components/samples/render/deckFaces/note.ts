/** 공책: 줄 친 종이와 붉은 여백 줄, 붙임쪽지. 표지는 이름표를 붙인 공책의 겉장이다 */
import { stack, styleOf, twoDigits } from "../deckKit";
import { pen, roundBox, sheet } from "../deckPen";
import { rect, TPart, words } from "../deckShapes";
import { digit, pageNumber, saidSize, TDeckFace } from "./face";

const PENCIL = "#ffb52e";
const SHADE = "#d9d3bd";
const MARGIN = 96;
const TILT = [-0.9, 0.8, -0.6, 1];

const lined = (w: number): TPart[] => [
  pen(Array.from({ length: 13 }, (_, i) => `M0 ${120 + i * 46}H${w}`).join(""), { line: "#dde9f2", width: 2 }),
  pen(`M${MARGIN - 6} 0V720M${MARGIN} 0V720`, { line: "#f0b8b8", width: 2 }),
];
/** 종이의 뚫린 구멍 */
const holes = pen("O44 150 13O44 360 13O44 570 13", { fill: "#e6e0c8" });
const wave = (x: number, y: number, count: number) => `M${x} ${y}${Array.from({ length: count }, (_, i) => `Q${x + i * 28 + 7} ${y - 9} ${x + i * 28 + 14} ${y}Q${x + i * 28 + 21} ${y + 9} ${x + i * 28 + 28} ${y}`).join("")}`;
/** 비스듬한 연필 */
const pencil = (x: number, y: number, turn: number): TPart[] => {
  const at = { x, y, turn };
  return [
    pen("R-210 -22 320 44", { fill: PENCIL }, at),
    pen("R-210 -8 320 16", { fill: "#f29a1f" }, at),
    pen("M110 -22L176 0L110 22Z", { fill: "#f3dcb4" }, at),
    pen("M152 -8L176 0L152 8Z", { fill: "#2c2a26" }, at),
    pen("R-238 -22 28 44", { fill: "#c9ced4" }, at),
    pen("M-238 -22H-256Q-276 -22 -276 0Q-276 22 -256 22H-238Z", { fill: "#f28b9a" }, at),
  ];
};

export const note: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    const rings = stack({ x: 0, y: 34, w: 0, h: 652 }, 12);
    return {
      background: look.cover,
      elements: [
        rect(0, 0, 112, 720, "#1c4280"),
        pen(rings.map(({ y }) => `O78 ${y + 24} 11`).join(""), { fill: "#12305f" }),
        pen(rings.map(({ y }) => `M78 ${y + 24}C40 ${y + 2} 8 ${y + 8} -10 ${y + 22}`).join(""), { line: "#d5dce6", width: 9 }),
        pen(roundBox(212, 120, 800, 452, 18), { fill: "#1c4280" }),
        pen(roundBox(204, 110, 800, 452, 18), { fill: look.paper }),
        pen("M204 196H1004M204 498H1004", { line: look.spark, width: 3 }),
        pen("M236 432H972", { line: look.line, width: 3 }),
        words(kicker, 240, 134, 728, 46, type.title(21, look.main, { valign: "middle" })),
        words(title, 240, 214, 728, 200, type.title(52, look.ink, { valign: "middle", spacing: 114 })),
        words(sub, 240, 442, 728, 48, type.text(21, look.ink, { valign: "middle" })),
        words(foot, 240, 510, 728, 40, type.text(18, look.dim, { valign: "middle" })),
        ...pencil(1090, 520, -58),
      ],
    };
  },
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    const middle = (w + MARGIN) / 2;
    const wide = w - MARGIN - 120;
    return {
      background: look.paper,
      elements: [
        ...lined(w),
        holes,
        pen(sheet(wide, 500), { fill: SHADE }, { x: middle + 6, y: 372, turn: -0.9 }),
        pen(sheet(wide, 500), { fill: look.art[0] }, { x: middle, y: 362, turn: -0.9 }),
        pen("O0 0 17", { fill: "#d64533" }, { x: middle, y: 136 }),
        pen("O0 0 6", { fill: "#f3a196" }, { x: middle - 5, y: 130 }),
        words(kicker, middle - wide / 2 + 50, 170, wide - 100, 44, type.title(21, look.main, { align: "center", valign: "middle" })),
        words(title, middle - wide / 2 + 50, 224, wide - 100, 216, type.title(saidSize(title, 48), look.ink, { align: "center", valign: "middle", spacing: 122 })),
        words(text, middle - wide / 2 + 60, 456, wide - 120, 100, type.text(21, look.ink, { align: "center" })),
      ],
    };
  },
  stage: (look, title, page, { w }) => ({
    background: look.paper,
    elements: [
      ...lined(w),
      holes,
      pageNumber(look, twoDigits(page), 8, 62, look.main, "center"),
      words(title, 124, 46, w - 200, 62, styleOf(look).title(34, look.ink, { valign: "middle" })),
      pen(wave(126, 120, 9), { line: PENCIL, width: 5 }),
    ],
    area: { x: 124, y: 168, w: w - 184, h: 492 },
  }),
  card: (look, { x, y, w, h }, at) => {
    const spot = { x: x + w / 2, y: y + h / 2, turn: TILT[at % 4] };
    return {
      parts: [
        pen(sheet(w - 4, h - 12), { fill: SHADE }, { ...spot, x: spot.x + 5, y: spot.y + 7 }),
        pen(sheet(w - 4, h - 12), { fill: look.art[at % 4] }, spot),
      ],
      ink: look.ink,
      dim: look.ink,
      accent: look.main,
    };
  },
  badge: (look, spot, at) => [
    pen(`M${spot[0] + 24} ${spot[1] + 2}C${spot[0] + 24} ${spot[1] + 32} ${spot[0] - 27} ${spot[1] + 32} ${spot[0] - 25} ${spot[1] - 2}C${spot[0] - 24} ${spot[1] - 32} ${spot[0] + 27} ${spot[1] - 30} ${spot[0] + 24} ${spot[1] + 8}`, { line: look.main, width: 3 }),
    digit(look, spot, at, look.main),
  ],
  row: (look, { x, y, w, h }) => [
    pen(roundBox(x, y + 7, w, h - 14, 6), { fill: look.paper, line: look.line, width: 2 }),
  ],
  trail: (look, spots) => [pen(spots.slice(1).map(([x, y], i) => `M${spots[i][0] + 36} ${y}H${x - 36}`).join(""), { line: look.spark, width: 4, dash: "dash" })],
  mat: (look, { x, y, w, h }) => [pen(roundBox(x - 14, y + 6, w + 28, h - 12, 8), { fill: look.paper, line: look.line, width: 2 })],
  head: (look) => ({ fill: look.art[3], color: look.ink }),
  under: (look, { x, y, w, h }) => [pen(`R${x - 10} ${y - 10} ${w + 20} ${h + 14}`, { fill: look.paper, line: look.line, width: 2 })],
};
