/** 칠판: 나무 테를 두른 칠판. 분필로 그린 그림과 삐뚤빼뚤한 테 */
import { styleOf, twoDigits } from "../deckKit";
import { pen, roundBox } from "../deckPen";
import { TPart, words } from "../deckShapes";
import { digit, pageNumber, saidSize, TDeckFace } from "./face";

const WOOD = "#a8753f";
const WOOD_EDGE = "#7b5229";

/** 나무 테와 분필 받침 */
const frame = (w: number): TPart[] => [
  pen(`R10 10 ${w - 20} 700`, { line: WOOD, width: 20 }),
  pen(`R22 22 ${w - 44} 676`, { line: WOOD_EDGE, width: 3 }),
];
const tray = (x: number, yellow: string, blue: string): TPart[] => [
  pen(roundBox(x - 14, 694, 330, 16, 6), { fill: WOOD_EDGE }),
  pen(`${roundBox(x, 684, 70, 12, 5)}${roundBox(x + 164, 684, 46, 12, 5)}`, { fill: "#f4f3ea" }),
  pen(roundBox(x + 80, 684, 34, 12, 5), { fill: yellow }),
  pen(roundBox(x + 122, 684, 34, 12, 5), { fill: blue }),
  pen(roundBox(x + 226, 674, 74, 22, 4), { fill: "#d9c7a8" }),
];
/** 손으로 그은 네모 */
const rough = (x: number, y: number, w: number, h: number, at: number) => {
  const bow = at % 2 ? 5 : -5;
  return `M${x + 5} ${y + 3}Q${x + w / 2} ${y + bow} ${x + w - 3} ${y + 2}Q${x + w - bow} ${y + h / 2} ${x + w - 4} ${y + h - 3}Q${x + w / 2} ${y + h - bow} ${x + 3} ${y + h - 2}Q${x + bow} ${y + h / 2} ${x + 5} ${y + 3}Z`;
};
/** 손으로 그은 밑줄 */
const scribble = (x: number, y: number, w: number) => `M${x} ${y + 3}Q${x + w * 0.3} ${y - 4} ${x + w * 0.55} ${y + 1}Q${x + w * 0.8} ${y + 5} ${x + w} ${y - 1}`;

const planet = "O190 158 50 M104 184C82 210 162 202 218 168C272 134 300 112 278 106M160 138Q180 126 204 134M154 164Q184 154 214 162";
const triangle = "M92 440V322L242 440ZM92 422h18v18M196 404Q214 412 218 440";
const bulb = "M1058 168C1032 154 1022 134 1022 114C1022 84 1046 62 1076 62C1106 62 1130 84 1130 114C1130 134 1120 154 1094 168C1090 176 1088 184 1088 194H1064C1064 184 1062 176 1058 168ZM1062 206H1090M1076 194V150L1062 134M1076 150L1090 134M1000 72L982 58M1152 72L1170 58M994 122H972M1158 122H1180";
const plane = "M976 372L1192 286L1106 452L1070 396ZM1070 396L1192 286";
const axes = "M96 630V500M74 610H250M86 512L96 498L106 512M238 602L252 610L238 618";
const sprout = "M1130 632V540M1130 576C1086 576 1076 550 1076 532C1110 532 1130 546 1130 576ZM1130 560C1130 526 1152 512 1184 512C1184 542 1166 560 1130 560Z";

export const chalk: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    const [yellow, blue, red, green] = look.art;
    return {
      background: look.paper,
      elements: [
        ...frame(1280),
        ...tray(480, yellow, blue),
        pen(`${planet}${bulb}`, { line: yellow, width: 5 }),
        pen(triangle, { line: blue, width: 5 }),
        pen(`${plane}${axes}M1076 636H1184`, { line: look.ink, width: 5 }),
        pen("M1040 424C990 466 946 452 904 494", { line: blue, width: 4, dash: "sysDot" }),
        pen("M104 588C132 498 190 498 232 588", { line: red, width: 5 }),
        pen(sprout, { line: green, width: 5 }),
        words(kicker, 300, 150, 680, 44, type.title(22, look.main, { align: "center", valign: "middle" })),
        words(title, 270, 208, 700, 204, type.title(54, look.ink, { align: "center", valign: "middle", spacing: 112 })),
        pen(scribble(470, 436, 320), { line: red, width: 6 }),
        words(sub, 300, 462, 620, 48, type.text(21, look.ink, { align: "center", valign: "middle" })),
        words(foot, 300, 568, 680, 40, type.text(18, look.dim, { align: "center", valign: "middle" })),
      ],
    };
  },
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    const [yellow, blue, red] = look.art;
    return {
      background: look.paper,
      elements: [
        ...frame(w),
        ...tray(90, yellow, blue),
        pen(`M96 250C70 150 190 110 ${w / 2} 112C${w - 190} 110 ${w - 70} 150 ${w - 96} 250`, { line: red, width: 5 }),
        pen(`M96 500C70 610 190 630 ${w / 2} 626C${w - 190} 630 ${w - 70} 610 ${w - 96} 500`, { line: blue, width: 5 }),
        words(kicker, 110, 158, w - 220, 44, type.title(22, look.main, { align: "center", valign: "middle" })),
        words(title, 110, 214, w - 220, 216, type.title(saidSize(title, 50), look.ink, { align: "center", valign: "middle", spacing: 122 })),
        words(text, 130, 452, w - 260, 100, type.text(21, look.dim, { align: "center", valign: "top" })),
      ],
    };
  },
  stage: (look, title, page, { w }) => ({
    background: look.paper,
    elements: [
      ...frame(w),
      words(title, 72, 56, w - 250, 66, styleOf(look).title(35, look.main, { valign: "middle" })),
      pen(scribble(72, 132, 300), { line: look.art[2], width: 5 }),
      pen(`O${w - 100} 90 30`, { line: look.ink, width: 4 }),
      pageNumber(look, twoDigits(page), w - 136, 74, look.ink, "center"),
    ],
    area: { x: 72, y: 172, w: w - 144, h: 474 },
  }),
  card: (look, { x, y, w, h }, at) => ({
    parts: [pen(rough(x, y, w, h, at), { line: look.art[at % 4], width: 5 })],
    ink: look.ink,
    dim: look.dim,
    accent: look.art[at % 4],
  }),
  badge: (look, spot, at) => [
    pen(`M${spot[0] + 25} ${spot[1] - 4}C${spot[0] + 28} ${spot[1] + 34} ${spot[0] - 28} ${spot[1] + 32} ${spot[0] - 25} ${spot[1]}C${spot[0] - 26} ${spot[1] - 34} ${spot[0] + 20} ${spot[1] - 34} ${spot[0] + 28} ${spot[1] - 14}`, { line: look.art[at % 4], width: 4 }),
    digit(look, spot, at, look.art[at % 4], 22),
  ],
  row: (look, { x, y, w }, at) => (at ? [pen(`M${x} ${y}H${x + w}`, { line: look.line, width: 3, dash: "dash" })] : []),
  trail: (look, spots) => [
    pen(
      spots
        .slice(1)
        .map(([x, y], i) => `M${spots[i][0] + 40} ${spots[i][1] + 4}Q${(spots[i][0] + x) / 2} ${y - 22} ${x - 44} ${y}M${x - 58} ${y - 16}L${x - 44} ${y}L${x - 62} ${y + 10}`)
        .join(""),
      { line: look.ink, width: 4 },
    ),
  ],
  head: (look) => ({ fill: look.soft, color: look.main }),
  under: (look, { x, y, w, h }) => [pen(rough(x - 14, y - 12, w + 28, h + 18, 1), { line: look.line, width: 4 })],
};
