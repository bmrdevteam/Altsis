/** 신문: 제호 줄 아래 머리기사와 판화, 기사는 줄로 나눈 단에 선다 */
import { split, styleOf, twoDigits } from "../deckKit";
import { pen } from "../deckPen";
import { box, rect, TPart, words } from "../deckShapes";
import { leadOf, underLead } from "./body";
import { BADGE, digit, pageNumber, saidSize, TDeckFace } from "./face";

/** 굵고 가는 두 줄 */
const rules = (x: number, y: number, w: number, color: string): TPart[] => [rect(x, y, w, 6, color), rect(x, y + 10, w, 1.5, color)];

/** 판화처럼 줄의 굵기로 밝기를 낸 해와 들판. 440×400 */
const plate = (x: number, y: number, ink: string, red: string, paper: string): TPart[] => {
  const at = { x, y };
  const sky = Array.from({ length: 13 }, (_, i) => `R0 ${8 + i * 20} 440 ${2 + i * 0.5}`).join("");
  const sun = Array.from({ length: 11 }, (_, i) => {
    const dy = -90 + i * 18;
    const half = Math.sqrt(Math.max(0, 100 ** 2 - dy ** 2));
    return `R${250 - half} ${160 + dy} ${half * 2} ${3 + i * 1.1}`;
  }).join("");
  const furrows = Array.from({ length: 12 }, (_, i) => `M${-20 + i * 42} 400L${120 + i * 26} 286`).join("");
  return [
    rect(x, y, 440, 400, "#efe9da"),
    pen(sky, { fill: ink }, at),
    pen("O250 160 108", { fill: paper }, at),
    pen(sun, { fill: red }, at),
    pen("M0 262C80 200 150 214 220 250C290 286 370 272 440 214V400H0Z", { fill: paper }, at),
    pen(furrows.replace("M-20 400", "M0 392"), { line: ink, width: 4 }, at),
    pen("M0 262C80 200 150 214 220 250C290 286 370 272 440 214", { line: ink, width: 5 }, at),
    pen("M0 346C100 316 180 330 280 356C340 370 400 366 440 350V400H0Z", { fill: ink }, at),
    pen("M70 236V150M70 196L48 172M70 184L92 158M388 246V178M388 212L372 194M388 206L406 184", { line: ink, width: 6 }, at),
    box(x, y, 440, 400, ink, 3),
  ];
};
/** 단 사이의 줄 */
const gutters = (areas: { x: number; y: number; h: number }[], gap: number, color: string) =>
  areas.slice(1).map(({ x, y, h }) => rect(x - gap / 2, y, 1.5, h, color));
const GAP = 48;

export const press: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    const print = Array.from({ length: 9 }, (_, i) => `R${64 + Math.floor(i / 3) * 226} ${596 + (i % 3) * 24} ${i % 3 === 2 ? 130 : 198} 7`).join("");
    return {
      background: look.paper,
      elements: [
        rect(64, 40, 1152, 2, look.ink),
        words(kicker, 64, 48, 560, 50, type.title(22, look.main, { valign: "middle" })),
        words(foot, 640, 48, 576, 50, type.text(18, look.ink, { align: "right", valign: "middle" })),
        ...rules(64, 104, 1152, look.ink),
        words(title, 64, 148, 660, 258, type.title(62, look.ink, { valign: "middle", spacing: 112 })),
        rect(64, 424, 660, 1.5, look.ink),
        words(sub, 64, 440, 660, 100, type.title(23, look.dim, { bold: false, valign: "middle", spacing: 130 })),
        ...plate(776, 152, look.ink, look.main, look.paper),
        rect(64, 566, 660, 1.5, look.line),
        pen(print, { fill: look.art[2] }),
        pen("R776 596 198 7R776 620 198 7R776 644 130 7R1002 596 214 7R1002 620 214 7R1002 644 160 7", { fill: look.art[2] }),
        ...rules(64, 680, 1152, look.ink),
      ],
    };
  },
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    const quote = "M0 60C0 24 22 4 54 0V16C36 22 28 32 28 44H54V96H0ZM76 60C76 24 98 4 130 0V16C112 22 104 32 104 44H130V96H76Z";
    return {
      background: look.paper,
      elements: [
        ...rules(64, 48, w - 128, look.ink),
        pen(quote, { fill: look.main }, { x: w / 2 - 65, y: 88 }),
        words(kicker, 110, 200, w - 220, 42, type.title(21, look.main, { align: "center", valign: "middle" })),
        words(title, 96, 246, w - 192, 212, type.title(saidSize(title, 50), look.ink, { align: "center", valign: "middle", spacing: 124 })),
        rect(w / 2 - 60, 480, 120, 1.5, look.ink),
        words(text, 130, 500, w - 260, 100, type.text(21, look.dim, { align: "center" })),
        ...rules(64, 660, w - 128, look.ink),
      ],
    };
  },
  stage: (look, title, page, { w }) => ({
    background: look.paper,
    elements: [
      ...rules(64, 36, w - 128, look.ink),
      words(title, 64, 58, w - 250, 76, styleOf(look).title(37, look.ink, { valign: "middle" })),
      pageNumber(look, twoDigits(page), w - 136, 80, look.main),
      rect(64, 144, w - 128, 1.5, look.ink),
    ],
    area: { x: 64, y: 176, w: w - 128, h: 484 },
  }),
  card: (look, { x, y, w, h }) => ({ parts: [rect(x, y, w, h, look.soft)], ink: look.ink, dim: look.dim, accent: look.main }),
  badge: (look, [x, y], at) => [rect(x - BADGE / 2 + 4, y - BADGE / 2 + 4, BADGE - 8, BADGE - 8, look.ink), digit(look, [x, y], at, look.on)],
  row: (look, { x, y, w }, at) => (at ? [rect(x, y, w, 1.5, look.line)] : []),
  trail: (look, spots) => [rect(spots[0][0], spots[0][1] - 1, spots[spots.length - 1][0] - spots[0][0], 2, look.ink)],
  head: (look) => ({ fill: look.deep, color: look.on }),
  under: () => [],
  bodies: {
    // 칸 대신 단을 나누는 줄만 긋는다
    points: ({ lead, items }, look, area) => {
      const type = styleOf(look);
      const cells = split(underLead(lead, area), items.length, GAP);
      return [
        ...leadOf(lead, look, area),
        ...gutters(cells, GAP, look.line),
        ...cells.flatMap(({ x, y, w, h }, i) => [
          words(String(i + 1), x, y, 100, 84, type.title(56, look.main, { valign: "middle", spacing: 90 })),
          words(items[i].title, x, y + 96, w, 52, type.title(26, look.ink, { valign: "middle" })),
          rect(x, y + 156, 48, 4, look.ink),
          words(items[i].text, x, y + 176, w, h - 184, type.text(20, look.dim, { spacing: 150 })),
        ]),
      ];
    },
    figures: ({ items }, look, area) => {
      const type = styleOf(look);
      const cells = split({ ...area, h: 340, y: area.y + 40 }, items.length, GAP);
      return [
        ...gutters(cells, GAP, look.line),
        ...cells.flatMap(({ x, y, w, h }, i) => [
          words(items[i].value, x, y, w, 130, type.title(70, i % 2 ? look.ink : look.main, { align: "center", valign: "middle", spacing: 95 })),
          words(items[i].label, x, y + 144, w, 48, type.title(24, look.ink, { align: "center", valign: "middle" })),
          words(items[i].text, x, y + 202, w, h - 202, type.text(20, look.dim, { align: "center" })),
        ]),
      ];
    },
    compare: ({ sides }, look, area) => {
      const type = styleOf(look);
      const cells = split(area, sides.length, GAP);
      return [
        ...gutters(cells, GAP, look.line),
        ...cells.flatMap(({ x, y, w, h }, i) => [
          rect(x, y, w, 60, i ? look.main : look.deep),
          words(sides[i].title, x + 20, y + 4, w - 40, 52, type.title(25, look.on, { valign: "middle" })),
          words(sides[i].items, x + 4, y + 88, w - 8, h - 96, type.text(21, look.ink, { gap: 14, bullet: true })),
        ]),
      ];
    },
  },
};
