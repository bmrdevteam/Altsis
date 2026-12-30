/** 밤하늘: 어두운 하늘에 노란 달과 별자리. 순서는 별을 이어 간다 */
import { styleOf, twoDigits } from "../deckKit";
import { pen, roundBox } from "../deckPen";
import { TPart, words } from "../deckShapes";
import { digit, pageNumber, saidSize, TDeckFace } from "./face";

const HALO = "#2b2647";
const HILL = "#0e0c22";
type TStar = [x: number, y: number, r: number];

/** 하늘에 흩은 작은 별 */
const SKY: TStar[] = [
  [40, 60, 2], [150, 26, 3], [320, 40, 2], [470, 18, 2], [610, 34, 3], [770, 20, 2], [900, 46, 2], [1010, 22, 3], [1250, 180, 2],
  [1262, 420, 3], [22, 300, 3], [30, 520, 2], [1244, 600, 2], [18, 690, 2], [380, 704, 2], [700, 700, 3], [1060, 706, 2],
];
const dots = (stars: TStar[], fill: string) => pen(stars.map(([x, y, r]) => `O${x} ${y} ${r}`).join(""), { fill });
/** 네 갈래로 빛나는 별 */
const glint = (stars: TStar[], fill: string) =>
  pen(stars.map(([x, y, r]) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`).join(""), { fill });
const chain = (stars: TStar[]) => stars.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");

export const night: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    const bear: TStar[] = [[640, 96, 6], [728, 70, 5], [800, 112, 5], [880, 134, 6], [902, 214, 5], [1000, 240, 6], [1018, 152, 5], [880, 134, 5]];
    return {
      background: look.cover,
      elements: [
        dots([...SKY, [520, 130, 2], [250, 120, 2], [1130, 300, 2]], "#cfc7ff"),
        pen("O1090 372 178", { fill: HALO }),
        pen("O1090 372 128", { fill: "#ffe7ad" }),
        pen("O1048 338 20O1128 416 28O1130 320 12O1062 426 13", { fill: "#f3d488" }),
        pen(chain(bear), { line: look.line, width: 3 }),
        dots(bear.slice(0, 7), look.spark),
        glint([[460, 84, 20], [1200, 120, 24], [196, 96, 14]], look.main),
        pen("M0 640C160 560 340 600 520 622C700 640 860 540 1030 560C1140 572 1220 600 1280 584V720H0Z", { fill: look.soft }),
        pen("M0 684C200 630 420 672 640 676C860 680 1060 620 1280 652V720H0Z", { fill: HILL }),
        pen("M806 640V600L840 572L874 600V640ZM868 640V604L902 580L936 604V640ZM930 634V596L964 568L998 596V634ZM992 634V604L1026 582L1060 604V634ZM1054 634V600L1088 574L1122 600V634Z", { fill: HILL }),
        pen("R820 610 14 16R848 610 14 16R890 614 14 16R950 608 14 16R978 608 14 16R1018 612 14 16R1076 610 14 16R1104 610 14 16", { fill: look.main }),
        words(kicker, 96, 176, 700, 44, type.title(22, look.main, { valign: "middle" })),
        words(title, 96, 228, 780, 200, type.title(56, look.ink, { valign: "middle", spacing: 112 })),
        words(sub, 96, 444, 700, 50, type.text(21, look.ink, { valign: "middle" })),
        words(foot, 96, 500, 700, 40, type.text(18, look.dim, { valign: "middle" })),
      ],
    };
  },
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    const middle = w / 2;
    return {
      background: look.cover,
      elements: [
        dots(SKY.filter(([x]) => x < w), "#cfc7ff"),
        pen(`O${middle} 1000 560`, { fill: HALO }),
        pen(`O${middle} 1000 440`, { fill: look.main }),
        pen(`O${middle - 180} 660 34O${middle + 150} 640 22O${middle + 20} 690 16O${middle - 60} 606 12`, { fill: "#f0bd48" }),
        glint([[120, 170, 26], [w - 130, 130, 32], [w - 210, 330, 16], [190, 380, 16]], look.spark),
        words(kicker, 120, 84, w - 240, 44, type.title(22, look.main, { align: "center", valign: "middle" })),
        words(title, 100, 134, w - 200, 220, type.title(saidSize(title, 50), look.ink, { align: "center", valign: "middle", spacing: 122 })),
        words(text, 170, 372, w - 340, 96, type.text(21, look.ink, { align: "center" })),
      ],
    };
  },
  stage: (look, title, page, { w }) => ({
    background: look.paper,
    elements: [
      dots(SKY.filter(([x]) => x < w), "#cfc7ff"),
      pen(`O${w - 104} 84 50`, { fill: HALO }),
      pen(`O${w - 104} 84 36`, { fill: "#ffe7ad" }),
      pageNumber(look, twoDigits(page), w - 140, 68, look.deep, "center"),
      glint([[84, 84, 24]], look.main),
      words(title, 124, 50, w - 320, 68, styleOf(look).title(35, look.ink, { valign: "middle" })),
    ],
    area: { x: 64, y: 156, w: w - 128, h: 500 },
  }),
  card: (look, { x, y, w, h }, at) => {
    const color = look.art[at % 4];
    return {
      parts: [pen(roundBox(x, y, w, h, 22), { fill: look.soft, line: look.line, width: 2 }), glint([[x + w - 44, y + 44, 18]], color)],
      ink: look.ink,
      dim: look.dim,
      accent: color,
    };
  },
  badge: (look, [x, y], at): TPart[] => [pen("O0 0 26", { fill: look.art[at % 4] }, { x, y }), digit(look, [x, y], at, look.deep)],
  row: (look, { x, y, w, h }, at) => [
    // 별을 잇는 줄이 번호 뒤로 지나간다
    pen(`M${x + 36} ${at ? y : y + h / 2}V${y + h}`, { line: look.line, width: 3 }),
    pen(roundBox(x + 72, y + 7, w - 72, h - 14, 18), { fill: look.soft }),
  ],
  trail: (look, spots) => [
    pen(spots.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(""), { line: look.line, width: 4 }),
    dots(spots.slice(1).map(([x, y], i): TStar => [(spots[i][0] + x) / 2, (spots[i][1] + y) / 2, 5]), look.ink),
  ],
  dip: (at) => [40, 0, 64, 16, 48][at % 5],
  head: (look) => ({ fill: look.line, color: look.ink }),
  under: (look, { x, y, w, h }) => [pen(roundBox(x - 8, y - 8, w + 16, h + 16, 14), { fill: look.soft })],
};
