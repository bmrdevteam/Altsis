/** 젤리: 말랑하고 동글동글한 덩어리와 웃는 얼굴. 판과 단추마다 아래가 도톰하다 */
import { styleOf, twoDigits } from "../deckKit";
import { pen, roundBox } from "../deckPen";
import { TPart, words } from "../deckShapes";
import { digit, pageNumber, saidSize, TDeckFace } from "./face";

/** 색마다 도톰한 아랫면의 짙은 색 */
const THICK = ["#e0a50c", "#df6262", "#3691dc", "#2fae6b"];
const FACE = "#1c3a2b";

/** 눈과 입이 있는 젤리. 너비 200, 바닥이 원점 */
const gummy = (x: number, y: number, scale: number, at: number, colors: readonly string[]): TPart[] => {
  const place = { x, y, scale };
  const body = (lift: number) => `M-100 ${-lift}V${-70 - lift}C-100 ${-150 - lift} -56 ${-180 - lift} 0 ${-180 - lift}C56 ${-180 - lift} 100 ${-150 - lift} 100 ${-70 - lift}V${-lift}Q100 ${20 - lift} 80 ${20 - lift}H-80Q-100 ${20 - lift} -100 ${-lift}Z`;
  return [
    pen(body(0), { fill: THICK[at] }, place),
    pen(body(16), { fill: colors[at] }, place),
    pen("M-70 -112C-66 -146 -46 -164 -22 -170Q-14 -166 -20 -158C-42 -148 -52 -132 -56 -110Q-64 -102 -70 -112Z", { fill: "#ffffff" }, place),
    pen("O-30 -92 9O30 -92 9", { fill: FACE }, place),
    pen("M-18 -68Q0 -48 18 -68", { line: FACE, width: 5 * scale }, place),
  ];
};
/** 아래가 도톰한 판 */
const slab = (x: number, y: number, w: number, h: number, r: number, fill: string, thick: string): TPart[] => [
  pen(roundBox(x, y + 9, w, h, r), { fill: thick }),
  pen(roundBox(x, y, w, h, r), { fill }),
];

export const jelly: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    return {
      background: look.cover,
      elements: [
        pen("O120 90 70O1190 210 100O40 420 46", { fill: "#cdeedd" }),
        ...slab(130, 62, 1020, 424, 56, "#ffffff", look.line),
        words(kicker, 200, 92, 880, 46, type.title(22, look.main, { align: "center", valign: "middle" })),
        words(title, 180, 146, 920, 206, type.title(56, look.ink, { align: "center", valign: "middle", spacing: 112 })),
        words(sub, 200, 364, 880, 48, type.text(21, look.dim, { align: "center", valign: "middle" })),
        words(foot, 200, 418, 880, 40, type.text(18, look.dim, { align: "center", valign: "middle" })),
        ...gummy(220, 690, 0.8, 0, look.art),
        ...gummy(440, 690, 1.02, 1, look.art),
        ...gummy(684, 690, 0.86, 2, look.art),
        ...gummy(914, 690, 1.06, 3, look.art),
        ...gummy(1120, 690, 0.66, 0, look.art),
      ],
    };
  },
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    return {
      background: look.main,
      elements: [
        pen(`O90 80 60O${w - 80} 300 110`, { fill: "#2a9558" }),
        pen(roundBox(70, 69, w - 140, 430, 60), { fill: "#136a38" }),
        pen(`M130 60H${w - 130}Q${w - 70} 60 ${w - 70} 120V430Q${w - 70} 490 ${w - 130} 490H330L250 566L262 490H130Q70 490 70 430V120Q70 60 130 60Z`, { fill: "#ffffff" }),
        words(kicker, 120, 92, w - 240, 44, type.title(22, look.main, { align: "center", valign: "middle" })),
        words(title, 110, 142, w - 220, 212, type.title(saidSize(title, 49), look.ink, { align: "center", valign: "middle", spacing: 122 })),
        words(text, 150, 368, w - 300, 96, type.text(21, look.dim, { align: "center" })),
        ...gummy(180, 704, 0.86, 0, look.art),
        ...gummy(w - 300, 704, 0.66, 1, look.art),
        ...gummy(w - 140, 704, 0.86, 2, look.art),
      ],
    };
  },
  stage: (look, title, page, { w }) => ({
    background: look.paper,
    elements: [
      ...slab(40, 34, w - 80, 88, 40, "#ffffff", look.line),
      pen("O94 78 24", { fill: look.spark }),
      pen("M86 72V77M102 72V77M86 85Q94 93 102 85", { line: FACE, width: 4 }),
      words(title, 138, 44, w - 330, 68, styleOf(look).title(33, look.main, { valign: "middle" })),
      pageNumber(look, twoDigits(page), w - 140, 62, look.dim),
    ],
    area: { x: 48, y: 158, w: w - 96, h: 516 },
  }),
  card: (look, { x, y, w, h }, at) => ({
    parts: [...slab(x, y, w, h - 10, 34, "#ffffff", look.art[at % 4])],
    ink: look.ink,
    dim: look.dim,
    accent: look.main,
  }),
  badge: (look, [x, y], at) => [
    pen(roundBox(x - 28, y - 22, 56, 54, 20), { fill: THICK[at % 4] }),
    pen(roundBox(x - 28, y - 28, 56, 54, 20), { fill: look.art[at % 4] }),
    digit(look, [x, y], at, look.ink, 22),
  ],
  row: (look, { x, y, w, h }) => [pen(roundBox(x, y + 6, w, h - 12, 28), { fill: "#ffffff", line: look.line, width: 4 })],
  trail: (look, spots) => [pen(spots.slice(1).map(([x, y], i) => `M${spots[i][0] + 44} ${y}H${x - 44}`).join(""), { line: look.line, width: 12, dash: "sysDot" })],
  head: (look) => ({ fill: look.soft, color: look.main }),
  under: (look, { x, y, w, h }) => slab(x - 14, y - 12, w + 28, h + 24, 30, "#ffffff", look.line),
};
