/** 오락실: 굵은 검은 테와 어긋난 그림자, 바둑판 띠, 네모 점으로 찍은 그림 */
import { styleOf, twoDigits } from "../deckKit";
import { pen, pens } from "../deckPen";
import { rect, TPart, words } from "../deckShapes";
import { digit, pageNumber, saidSize, TDeckFace } from "./face";

const EDGE = 5;
/** 네모 점 그림. #이 찍히는 자리다 */
const INVADER = ["..#.....#..", "...#...#...", "..#######..", ".##.###.##.", "###########", "#.#######.#", "#.#.....#.#", "...##.##..."];
const HEART = [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."];
const TROPHY = ["#########", "#.#####.#", "#.#####.#", ".#######.", "...###...", "....#....", "..#####.."];

/** 한 줄에 이어진 점은 네모 하나로 묶는다 */
const pixels = (picture: string[], x: number, y: number, size: number, fill: string) =>
  pen(picture.flatMap((line, row) => Array.from(line.matchAll(/#+/g), (run) => `R${x + run.index! * size} ${y + row * size} ${run[0].length * size} ${size}`)).join(""), { fill });
/** 검은 띠에 흰 네모를 어긋나게 놓은 바둑판 */
const checker = (y: number, w: number, dark: string): TPart[] => [
  rect(0, y, w, 40, dark),
  ...pens(Array.from({ length: Math.ceil(w / 40) }, (_, i) => `R${i * 40} ${y} 20 20R${i * 40 + 20} ${y + 20} 20 20`), { fill: "#ffffff" }),
];
/** 테를 두르고 그림자를 어긋나게 깐 판 */
const plate = (x: number, y: number, w: number, h: number, fill: string, dark: string, drop = 10): TPart[] => [
  rect(x + drop, y + drop, w, h, dark),
  pen(`R${x} ${y} ${w} ${h}`, { fill, line: dark, width: EDGE }),
];

export const arcade: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    const [pink, , green, orange] = look.art;
    return {
      background: look.cover,
      elements: [
        pen("M640 300L0 0H220ZM640 300L460 0H760ZM640 300L1000 0H1280ZM640 300L1280 180V400ZM640 300L1280 620V720H1080ZM640 300L820 720H500ZM640 300L240 720H0V640ZM640 300L0 420V200Z", { fill: "#3a4ff0" }),
        ...checker(680, 1280, look.deep),
        ...plate(170, 150, 940, 340, look.paper, look.deep, 14),
        ...plate(214, 106, 420, 66, pink, look.deep, 6),
        words(kicker, 230, 114, 388, 50, type.title(22, look.ink, { align: "center", valign: "middle" })),
        words(title, 214, 192, 852, 200, type.title(58, look.ink, { align: "center", valign: "middle", spacing: 108 })),
        words(sub, 214, 404, 852, 56, type.text(22, look.ink, { bold: true, align: "center", valign: "middle" })),
        pixels(INVADER, 60, 530, 12, green),
        pixels(INVADER, 1090, 530, 12, pink),
        pixels(HEART, 944, 36, 10, pink),
        pixels(HEART, 1036, 36, 10, pink),
        pixels(HEART, 1128, 36, 10, orange),
        words(foot, 250, 560, 780, 44, type.text(20, look.on, { bold: true, align: "center", valign: "middle" })),
      ],
    };
  },
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    return {
      background: look.spark,
      elements: [
        ...checker(0, w, look.deep),
        ...checker(680, w, look.deep),
        ...plate(80, 96, w - 174, 412, "#ffffff", look.deep, 14),
        pixels(TROPHY, w - 196, 530, 14, look.paper),
        pixels(INVADER, 40, 572, 9, look.main),
        words(kicker, 120, 118, w - 254, 46, type.title(22, look.main, { align: "center", valign: "middle" })),
        words(title, 110, 168, w - 234, 206, type.title(saidSize(title, 50), look.ink, { align: "center", valign: "middle", spacing: 118 })),
        words(text, 150, 386, w - 314, 104, type.text(21, look.ink, { bold: true, align: "center" })),
      ],
    };
  },
  stage: (look, title, page, { w }) => ({
    background: look.paper,
    elements: [
      rect(0, 0, w, 96, look.deep),
      ...checker(96, w, look.deep),
      words(title, 56, 14, w - 300, 68, styleOf(look).title(36, look.on, { valign: "middle" })),
      pixels(HEART, w - 200, 28, 7, look.spark),
      pageNumber(look, twoDigits(page), w - 136, 32, "#ffffff"),
    ],
    area: { x: 56, y: 172, w: w - 124, h: 488 },
  }),
  card: (look, { x, y, w, h }, at) => ({
    parts: [...plate(x, y, w, h, "#ffffff", look.deep), pen(`R${x} ${y} ${w} 22`, { fill: look.art[at % 4], line: look.deep, width: EDGE })],
    ink: look.ink,
    dim: look.dim,
    accent: look.main,
  }),
  badge: (look, [x, y], at) => [
    pen(`R${x - 24} ${y - 25} 48 48`, { fill: look.art[at % 4], line: look.deep, width: 4 }),
    digit(look, [x, y - 1], at, at % 4 === 1 ? "#ffffff" : look.ink, 22),
  ],
  row: (look, { x, y, w, h }) => plate(x, y + 5, w, h - 15, "#ffffff", look.deep, 6),
  // 네모 점이 다음 칸까지 이어진다
  trail: (look, spots) =>
    pens(
      spots.slice(1).flatMap(([x, y], i) => {
        const [left, top] = spots[i];
        return [1, 2, 3, 4].map((dot) => `R${left + 24 + ((x - left - 48) * dot) / 5 - 6} ${top + ((y - top) * dot) / 5 - 6} 12 12`);
      }),
      { fill: look.deep },
    ),
  dip: (at) => Math.max(0, 96 - at * 24),
  head: (look) => ({ fill: look.main, color: "#ffffff" }),
  under: (look, { x, y, w, h }) => plate(x, y, w, h, "#ffffff", look.deep),
};
