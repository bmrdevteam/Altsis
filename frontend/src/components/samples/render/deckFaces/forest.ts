/** 숲길: 산과 소나무 사이로 오솔길이 내려온다. 칸은 길가의 팻말이고 순서는 오솔길을 따라간다 */
import { styleOf, twoDigits } from "../deckKit";
import { pen, roundBox } from "../deckPen";
import { TPart, words } from "../deckShapes";
import { digit, pageNumber, saidSize, TDeckFace } from "./face";

const POST = "#a9743f";
const TRAIL = "#d9b65c";

/** 소나무들. 한 빛깔의 나무는 그림 하나로 묶는다 */
const pines = (spots: [x: number, y: number, size: number][], fill: string) =>
  pen(
    spots
      .map(([x, y, s]) => `M${x} ${y - 120 * s}L${x + 32 * s} ${y - 66 * s}H${x + 18 * s}L${x + 46 * s} ${y - 26 * s}H${x + 26 * s}L${x + 58 * s} ${y + 16 * s}H${x - 58 * s}L${x - 26 * s} ${y - 26 * s}H${x - 46 * s}L${x - 18 * s} ${y - 66 * s}H${x - 32 * s}Z`)
      .join(""),
    { fill },
  );
/** 쪽 아래의 언덕과 나무 */
const ground = (w: number, look: { art: readonly string[]; deep: string }): TPart[] => [
  pen(`M0 684C${w * 0.2} 650 ${w * 0.4} 690 ${w * 0.6} 676C${w * 0.75} 664 ${w * 0.9} 660 ${w} 676V720H0Z`, { fill: look.art[1] }),
  pines([[34, 700, 0.42], [70, 706, 0.3], [w - 118, 706, 0.34], [w - 76, 702, 0.5], [w - 28, 706, 0.38]], look.deep),
];

export const forest: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    const [near, middle, far, sun] = look.art;
    return {
      background: look.cover,
      elements: [
        pen("O1064 150 80", { fill: sun }),
        pen("M0 490L170 400L320 470L560 352L760 470L930 372L1280 490V720H0Z", { fill: far }),
        pen("M560 352L624 390L592 386L566 406L538 386L490 386Z", { fill: "#f4fbf6" }),
        pen("M0 540C200 470 420 520 640 536C860 552 1080 480 1280 524V720H0Z", { fill: middle }),
        pines([[70, 540, 0.6], [130, 532, 0.8], [330, 530, 0.62], [900, 534, 0.66], [968, 526, 0.86], [1150, 514, 0.7]], "#4d8a6c"),
        pen("M0 612C260 540 460 612 700 604C940 596 1100 570 1280 602V720H0Z", { fill: near }),
        pen("M800 720C840 672 980 676 926 640C890 618 810 622 848 602", { line: "#f3e2ae", width: 24 }),
        pines([[48, 640, 1.4], [168, 640, 1.05], [1060, 632, 1.2], [1180, 642, 1.62]], look.deep),
        words(kicker, 120, 52, 840, 44, type.title(22, look.main, { valign: "middle" })),
        words(title, 120, 100, 860, 202, type.title(52, look.ink, { valign: "middle", spacing: 110 })),
        words(sub, 120, 302, 780, 46, type.text(21, look.ink, { valign: "middle" })),
        words(foot, 214, 668, 580, 40, type.text(18, look.on, { valign: "middle" })),
      ],
    };
  },
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    return {
      background: look.deep,
      elements: [
        pen(`O${w / 2} 760 330`, { fill: "#2a6049" }),
        pen(`O${w / 2} 780 230`, { fill: "#37735a" }),
        pines([[70, 700, 2.7], [260, 716, 1.9], [w - 250, 716, 2.0], [w - 64, 700, 2.9]], "#143a2b"),
        pines([[168, 726, 1.5], [350, 730, 1.0], [w - 156, 726, 1.5], [w - 340, 730, 1.1]], look.art[0]),
        words(kicker, 130, 92, w - 260, 44, type.title(22, look.spark, { align: "center", valign: "middle" })),
        words(title, 110, 144, w - 220, 230, type.title(saidSize(title, 50), look.on, { align: "center", valign: "middle", spacing: 122 })),
        words(text, 190, 396, w - 380, 100, type.text(21, look.onDim, { align: "center" })),
      ],
    };
  },
  stage: (look, title, page, { w }) => ({
    background: look.paper,
    elements: [
      ...ground(w, look),
      pen(roundBox(64, 44, 14, 66, 7), { fill: look.spark }),
      words(title, 98, 44, w - 280, 66, styleOf(look).title(35, look.ink, { valign: "middle" })),
      pen(`O${w - 100} 77 30`, { fill: look.spark }),
      pageNumber(look, twoDigits(page), w - 136, 61, look.ink, "center"),
    ],
    area: { x: 64, y: 142, w: w - 128, h: 494 },
  }),
  card: (look, { x, y, w, h }, at) => ({
    parts: [
      pen(`R${x + w * 0.22} ${y + h - 30} 16 60R${x + w * 0.78 - 16} ${y + h - 30} 16 60`, { fill: POST }),
      pen(roundBox(x, y + 5, w, h - 26, 22), { fill: look.line }),
      pen(roundBox(x, y, w, h - 28, 22), { fill: "#ffffff" }),
      pen(`M${x} ${y + 22}Q${x} ${y} ${x + 22} ${y}H${x + w - 22}Q${x + w} ${y} ${x + w} ${y + 22}Z`, { fill: [look.spark, look.art[1], "#e58a5b", look.art[2]][at % 4] }),
    ],
    ink: look.ink,
    dim: look.dim,
    accent: look.main,
  }),
  badge: (look, [x, y], at) => [pen("O0 0 26", { fill: look.main }, { x, y }), digit(look, [x, y], at, look.on)],
  row: (look, { x, y, w, h }) => [pen(roundBox(x, y + 6, w, h - 12, 18), { fill: "#ffffff", line: look.line, width: 2 })],
  trail: (look, spots) => {
    const road = spots.slice(1).map(([x, y], i) => `M${spots[i][0]} ${spots[i][1]}C${(spots[i][0] + x) / 2} ${spots[i][1] - 26} ${(spots[i][0] + x) / 2} ${y + 26} ${x} ${y}`).join("");
    return [pen(road, { line: "#f3e2ae", width: 24 }), pen(road, { line: TRAIL, width: 4, dash: "dash" })];
  },
  dip: (at) => (at % 2) * 44,
  head: (look) => ({ fill: look.main, color: look.on }),
  under: (look, { x, y, w, h }) => [pen(roundBox(x - 10, y - 10, w + 20, h + 20, 14), { fill: "#ffffff" })],
};
